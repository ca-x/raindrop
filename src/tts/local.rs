//! Local inference. Only pinned weights are downloadable; native code is operator-installed.
use super::{SpeechError as Error, repository::Settings};
use Error::{InvalidInput, Storage, Upstream, UpstreamInvalid};
use base64::{Engine, engine::general_purpose::STANDARD};
use neutts_mini_1::{self as neu, Language};
use raindrop_tts::SpeechParameters;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Cursor,
    path::{Path, PathBuf},
    time::Duration,
};
use uuid::Uuid;

type Result<T> = std::result::Result<T, Error>;
// Keep native model files stable until the last inference handle is dropped, even on HTTP cancellation.
static ENGINE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
static DOWNLOAD: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

#[derive(Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Backend {
    #[default]
    Openai,
    Mili,
    Neutts,
}
impl Backend {
    pub fn remote(&self) -> bool {
        *self == Self::Openai
    }
    pub fn valid(self, p: &SpeechParameters) -> bool {
        match self {
            Self::Openai => true,
            Self::Mili => {
                p.model == "mili-tts-zh"
                    && matches!(p.voice.as_str(), "suqing" | "linxi" | "luchuan")
            }
            Self::Neutts => {
                p.model == "neutts-mini-1"
                    && p.speed == 1.
                    && (STOCK.contains(&p.voice.as_str()) || voice_id(&p.voice).is_ok())
            }
        }
    }
}
const STOCK: &[&str] = &["mei", "wei", "hao", "amelia", "oscar"];
struct Asset {
    id: &'static str,
    file: &'static str,
    size: usize,
    hash: &'static str,
}
const ASSETS: &[Asset] = &[
    Asset {
        id: "backbone",
        file: "neutts-backbone-q8_0.gguf",
        size: 54083840,
        hash: "03385d49ed39ff33cb560cb996b4d687c2bd504d9f9cc4bc1e829ee6deb7c119",
    },
    Asset {
        id: "decoder",
        file: "neutts-decoder-q8_0.gguf",
        size: 24452704,
        hash: "3d08dd4dc9ba827b15aa14dc6e3f84bf5fee78d72f4e70ceb204090025bdc72d",
    },
    Asset {
        id: "voice-encoder",
        file: "neutts-voice-encoder-q8_0.gguf",
        size: 49207712,
        hash: "716fae94ff76eabd4dca162e6b07f37f4c8b020478bf67ee84dc0b7f9a7a4f08",
    },
    Asset {
        id: "linxi",
        file: "linxi-8896fa5bcf.gguf",
        size: 5054688,
        hash: "8896fa5bcf90febedffa89674152c9da0a23a58ae4e03b5997af30d185a0c12e",
    },
    Asset {
        id: "luchuan",
        file: "luchuan-4628d5b23f.gguf",
        size: 5054688,
        hash: "4628d5b23f1f43fc59fee7ba1264cd3b62963849cc3648ccb3e2e3e2db86193e",
    },
    Asset {
        id: "suqing",
        file: "suqing-37d2f9f175.gguf",
        size: 5054688,
        hash: "37d2f9f1754fe12b677038dc17d2cbfef2ca4c29d0d1af244312efb31af5c8f0",
    },
    Asset {
        id: "yomi",
        file: "yomi-fe32d8f5f5.gguf",
        size: 1969088,
        hash: "fe32d8f5f578ffae197ff47a2e3851adc4b15ceafe1a2394245f40fe69d10a7d",
    },
];
fn asset(id: &str) -> Result<&'static Asset> {
    ASSETS.iter().find(|a| a.id == id).ok_or(InvalidInput)
}
impl Asset {
    fn matches(&self, bytes: &[u8]) -> bool {
        bytes.len() == self.size && format!("{:x}", Sha256::digest(bytes)) == self.hash
    }
    fn read(&self, root: &Path) -> Result<Vec<u8>> {
        let bytes = fs::read(root.join(self.file)).map_err(|_| Error::NotFound)?;
        if !self.matches(&bytes) {
            return Err(UpstreamInvalid);
        }
        Ok(bytes)
    }
    async fn fetch(&self) -> Result<Vec<u8>> {
        let url = if self.file.starts_with("neutts-") {
            format!(
                "https://www.modelscope.cn/models/neuphonic/neutts-mini-1/resolve/1a06043e73433b7c553406ceb0e98a4dc94e60fa/{}?view=false",
                self.file
            )
        } else {
            format!("https://kevinzhow.github.io/mili-tts/bin/{}", self.file)
        };
        let client = crate::http_client_builder()
            .https_only(true)
            .user_agent(concat!("Raindrop/", env!("CARGO_PKG_VERSION")))
            .timeout(Duration::from_secs(180))
            .build()
            .map_err(|_| Upstream)?;
        let mut response = client
            .get(url)
            .send()
            .await
            .and_then(reqwest::Response::error_for_status)
            .inspect_err(|e| tracing::warn!(model=self.id, status=?e.status(), connect=e.is_connect(), "model download failed"))
            .map_err(|_| Upstream)?;
        let mut data = Vec::with_capacity(self.size);
        while let Some(bytes) = response.chunk().await.map_err(|_| Upstream)? {
            if data.len() + bytes.len() > self.size {
                return Err(UpstreamInvalid);
            }
            data.extend_from_slice(&bytes);
        }
        if !self.matches(&data) {
            return Err(UpstreamInvalid);
        }
        Ok(data)
    }
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    let guard = ENGINE.lock().await;
    tokio::task::spawn_blocking(move || {
        let _guard = guard;
        f()
    })
    .await
    .map_err(|_| Upstream)?
}

pub async fn change_model(root: PathBuf, id: &str, remove: bool) -> Result<()> {
    let a = asset(id)?;
    let _guard = DOWNLOAD.try_lock().map_err(|_| Error::RateLimited)?;
    let bytes = if remove { None } else { Some(a.fetch().await?) };
    blocking(move || {
        let path = root.join(a.file);
        if let Some(data) = bytes {
            fs::create_dir_all(&root).map_err(|_| Storage)?;
            let tmp = tempfile::NamedTempFile::new_in(root).map_err(|_| Storage)?;
            fs::write(tmp.path(), data).map_err(|_| Storage)?;
            tmp.persist(path).map_err(|_| Storage)?;
        } else {
            fs::remove_file(path).map_err(|_| Storage)?;
        }
        Ok(())
    })
    .await
}
fn runtime_dir() -> Option<PathBuf> {
    std::env::var_os("RAINDROP_NEUTTS_RUNTIME")
        .map(PathBuf::from)
        .filter(|p| {
            p.is_absolute()
                && p.join("neutts-data").is_dir()
                && p.join("voices").is_dir()
                && p.join(format!(
                    "{}neutts{}",
                    std::env::consts::DLL_PREFIX,
                    std::env::consts::DLL_SUFFIX
                ))
                .is_file()
        })
}
fn neu_model(root: &Path, encoder: bool) -> Result<neu::Model> {
    let dir = runtime_dir().ok_or(Error::Disabled)?;
    asset("backbone")?.read(root)?;
    asset("decoder")?.read(root)?;
    if encoder {
        asset("voice-encoder")?.read(root)?;
    }
    // SAFETY: only the operator's trusted, immutable 2.0.1 installation is loaded.
    // No request controls this path; pinned weights are protected by ENGINE.
    let runtime = unsafe { neu::Runtime::load(dir) }.map_err(|_| Upstream)?;
    runtime.open(root).map_err(|_| Upstream)
}
fn voice_dir(root: &Path, user: &str) -> PathBuf {
    root.join("voices")
        .join(blake3::hash(user.as_bytes()).to_hex().as_str())
}
fn voice_id(id: &str) -> Result<Uuid> {
    Uuid::parse_str(id).map_err(|_| InvalidInput)
}
#[derive(Deserialize, Serialize)]
struct Voice {
    id: Uuid,
    name: String,
    transcript: String,
    lang: String,
}
fn language(lang: &str) -> Result<Language> {
    match lang {
        "zh" => Ok(Language::Chinese),
        "en" => Ok(Language::English),
        _ => Err(InvalidInput),
    }
}
fn metadata(path: &Path) -> Result<Voice> {
    serde_json::from_slice(&fs::read(path.join("voice.json")).map_err(|_| Error::NotFound)?)
        .map_err(|_| Storage)
}
fn voices(dir: &Path) -> Result<Vec<Voice>> {
    if !dir.exists() {
        return Ok(vec![]);
    }
    let mut list = vec![];
    for entry in fs::read_dir(dir).map_err(|_| Storage)? {
        let entry = entry.map_err(|_| Storage)?;
        if voice_id(&entry.file_name().to_string_lossy()).is_ok() {
            list.push(metadata(&entry.path())?);
        }
    }
    list.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(list)
}
pub async fn inventory(root: PathBuf, user: &str, admin: bool) -> Result<serde_json::Value> {
    let dir = voice_dir(&root, user);
    tokio::task::spawn_blocking(move || {
        let models = ASSETS
            .iter()
            .map(|a| {
                let installed = root
                    .join(a.file)
                    .metadata()
                    .is_ok_and(|m| m.len() == a.size as u64);
                serde_json::json!({"id":a.id, "size":a.size, "installed":installed})
            })
            .collect::<Vec<_>>();
        let custom = voices(&dir)?
            .into_iter()
            .map(|v| serde_json::json!({"id": v.id, "name": v.name}))
            .collect::<Vec<_>>();
        Ok(serde_json::json!({
            "admin": admin, "runtime": runtime_dir().is_some(),
            "models": models, "voices": custom, "stock": STOCK
        }))
    })
    .await
    .map_err(|_| Storage)?
}
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Recording {
    name: String,
    transcript: String,
    lang: String,
    wav: String,
    consent: bool,
}
pub async fn extract(root: PathBuf, user: &str, r: Recording) -> Result<Uuid> {
    let lang = language(&r.lang)?;
    if !r.consent
        || r.name.trim().is_empty()
        || r.name.len() > 128
        || r.transcript.trim().is_empty()
        || r.transcript.chars().count() > 500
    {
        return Err(InvalidInput);
    }
    let dir = voice_dir(&root, user);
    blocking(move || {
        if voices(&dir)?.len() >= 32 {
            return Err(Error::RateLimited);
        }
        let bytes = STANDARD.decode(r.wav).map_err(|_| InvalidInput)?;
        if bytes.len() > 5 * 1024 * 1024 {
            return Err(InvalidInput);
        }
        let wav = neu::Wav::decode(&bytes).map_err(|_| InvalidInput)?;
        if !(2. * wav.sample_rate as f64..=20. * wav.sample_rate as f64)
            .contains(&(wav.samples.len() as f64))
        {
            return Err(InvalidInput);
        }
        let mut model = neu_model(&root, true)?;
        fs::create_dir_all(&dir).map_err(|_| Storage)?;
        let tmp = tempfile::tempdir_in(&dir).map_err(|_| Storage)?;
        let v = Voice {
            id: Uuid::new_v4(),
            name: r.name,
            transcript: r.transcript.trim().into(),
            lang: r.lang,
        };
        model
            .create_voice(
                &wav.samples,
                wav.sample_rate,
                &v.transcript,
                lang,
                tmp.path().join("voice.mtv"),
            )
            .map_err(|_| InvalidInput)?;
        fs::write(
            tmp.path().join("voice.json"),
            serde_json::to_vec(&v).map_err(|_| Storage)?,
        )
        .map_err(|_| Storage)?;
        fs::rename(tmp.path(), dir.join(v.id.to_string())).map_err(|_| Storage)?;
        Ok(v.id)
    })
    .await
}
pub async fn remove_voice(root: PathBuf, user: &str, id: &str) -> Result<()> {
    let path = voice_dir(&root, user).join(voice_id(id)?.to_string());
    blocking(move || fs::remove_dir_all(path).map_err(|_| Error::NotFound)).await
}

pub(super) async fn synthesize(
    root: PathBuf,
    user: &str,
    s: &Settings,
    text: &str,
) -> Result<Vec<u8>> {
    let dir = voice_dir(&root, user);
    let p = s.parameters();
    let backend = s.backend;
    let text = text.to_owned();
    blocking(move || match backend {
        Backend::Openai => Err(InvalidInput),
        Backend::Mili => mili(&root, &p, &text),
        Backend::Neutts => {
            let mut model = neu_model(&root, false)?;
            let mut voice = if STOCK.contains(&p.voice.as_str()) {
                model.stock_voice(&p.voice).map_err(|_| Upstream)?
            } else {
                let path = dir.join(voice_id(&p.voice)?.to_string());
                let v = metadata(&path)?;
                model
                    .open_voice(path.join("voice.mtv"), &v.transcript, language(&v.lang)?)
                    .map_err(|_| Upstream)?
            };
            let audio = voice.synthesize_long(&text).map_err(|_| Upstream)?;
            let mut out = vec![];
            audio.write_wav(&mut out).map_err(|_| UpstreamInvalid)?;
            Ok(out)
        }
    })
    .await
}
fn mili(root: &Path, p: &SpeechParameters, text: &str) -> Result<Vec<u8>> {
    use chibi_tts::model::{Model, Options};
    use zh_frontend::{MiliYomiZh, ZhFrontend, symbols::symbol_id};
    let bytes = asset(&p.voice)?.read(root)?;
    let gguf = chibi_core::gguf::read(&bytes).map_err(|_| UpstreamInvalid)?;
    let model = Model::new(&gguf).map_err(|_| UpstreamInvalid)?;
    let frontend = ZhFrontend::new();
    let yomi = asset("yomi")?;
    let sentences = if root.join(yomi.file).exists() {
        let neural = MiliYomiZh::from_bytes(&yomi.read(root)?).map_err(|_| UpstreamInvalid)?;
        frontend.frontend_sentences_with_neural(text, 60, &neural)
    } else {
        frontend.frontend_sentences(text, 60)
    };
    let opts = Options {
        voice: 0,
        speed: p.speed as f32,
        pitch_shift: 0.,
        pitch_range: 1.,
        seed: 42,
    };
    let mut out = vec![];
    let mut writer = hound::WavWriter::new(
        Cursor::new(&mut out),
        hound::WavSpec {
            channels: 1,
            sample_rate: 24000,
            bits_per_sample: 16,
            sample_format: hound::SampleFormat::Int,
        },
    )
    .map_err(|_| Storage)?;
    for sentence in sentences {
        let ids = sentence
            .symbols
            .iter()
            .map(|s| symbol_id(s).map(usize::from).ok_or(InvalidInput))
            .collect::<Result<Vec<_>>>()?;
        let tones = sentence
            .tones
            .into_iter()
            .map(usize::from)
            .collect::<Vec<_>>();
        let audio = model
            .synthesize::<String>(&ids, &tones, &opts, None, None, Ok)
            .map_err(|_| UpstreamInvalid)?;
        for sample in audio.audio {
            writer
                .write_sample((sample.clamp(-1., 1.) * 32767.) as i16)
                .map_err(|_| Storage)?;
        }
    }
    if writer.duration() == 0 {
        return Err(InvalidInput);
    }
    writer.finalize().map_err(|_| Storage)?;
    Ok(out)
}

#[tokio::test]
#[ignore = "downloads pinned weights from GitHub Pages and ModelScope"]
async fn install_and_remove_weights() {
    crate::feeds::install_ring_crypto_provider().unwrap();
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path();
    for id in ["suqing", "decoder"] {
        assert!(change_model(root.into(), id, false).await.is_ok(), "{id}");
        let model = asset(id).ok().unwrap();
        assert!(model.read(root).is_ok());
        assert!(change_model(root.into(), id, true).await.is_ok());
        assert!(!root.join(model.file).exists());
    }
}
