//! Only the address exchange owns a remote Api. No generic proxy or remote
//! content method is exposed to the QuickJS runtime.
use crate::{
    api::{self, Api, ApiError, EntryPatch, Filter, Query},
    local,
    preferences::Preferences,
    speech::{Config, Playback, Status, VOICES},
    sync::{self, IntentStatus, Profile},
};
use serde_json::{Value, json};
use std::sync::{LazyLock, Mutex};
use zeroize::Zeroizing;

static LIBRARY: Mutex<Option<Api>> = Mutex::new(None);
static SESSION: Mutex<Option<(Api, Profile)>> = Mutex::new(None);
static PLAYER: LazyLock<Playback> = LazyLock::new(Playback::default);

pub async fn command(action: String, payload: String) -> String {
    let path = local::data_dir();
    let payload = Zeroizing::new(payload);
    let result = api::background(move || {
        let mut library = LIBRARY.lock().map_err(|_| ApiError::LocalData)?;
        let api = match library.as_ref() {
            Some(api) => api.clone(),
            None => {
                let api = Api::local(path?)?;
                *library = Some(api.clone());
                api
            }
        };
        drop(library);
        let args = serde_json::from_str(&payload).map_err(|_| ApiError::Response)?;
        dispatch(&api, &action, args)
    })
    .await;
    match result {
        Ok(data) => json!({"data":data}),
        Err(error) => json!({"error":error.message(), "code":format!("{error:?}")}),
    }
    .to_string()
}

fn id(args: &Value) -> Result<&str, ApiError> {
    args["id"]
        .as_str()
        .filter(|s| {
            !s.is_empty()
                && s.len() <= 256
                && s.bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
        })
        .ok_or(ApiError::Response)
}

fn dispatch(api: &Api, action: &str, mut args: Value) -> Result<Value, ApiError> {
    let core = api.local_core().ok_or(ApiError::LocalData)?;
    match action {
        "open" => {
            Ok(json!({"preferences":Preferences::load(&core).ok(),"feeds":api.subscriptions()?}))
        }
        "preferences" => {
            Preferences::load(&core)?;
            let prefs: Preferences =
                serde_json::from_value(args).map_err(|_| ApiError::Response)?;
            prefs.save(&core)?;
            Ok(json!(prefs))
        }
        "feeds" => Ok(json!(api.subscriptions()?)),
        "subscribe" => Ok(json!(
            api.subscribe(args["url"].as_str().ok_or(ApiError::Address)?.trim())?
        )),
        "remove" => {
            sync::unsubscribe(api, id(&args)?)?;
            Ok(Value::Null)
        }
        "refresh" => {
            api.refresh(id(&args)?)?;
            Ok(Value::Null)
        }
        "entries" => {
            let query = Query {
                filter: match args["filter"].as_str() {
                    Some("unread") => Filter::Unread,
                    Some("starred") => Filter::Starred,
                    _ => Filter::All,
                },
                feed_id: args["feed"].as_str().map(str::to_owned),
                search: args["search"].as_str().unwrap_or_default().to_owned(),
            };
            Ok(json!(api.entries(&query, args["cursor"].as_str())?))
        }
        "entry" => {
            let mut entry = api.entry(id(&args)?)?;
            entry.canonical_url = entry.canonical_url.as_deref().and_then(api::external_url);
            Ok(json!(entry))
        }
        "patch" => {
            let patch: EntryPatch =
                serde_json::from_value(args["patch"].take()).map_err(|_| ApiError::Response)?;
            Ok(json!(api.patch(id(&args)?, patch)?))
        }
        "voice" => Ok(json!({"config":api.read::<Config>("api/v1/plugins/tts")?,"voices":VOICES})),
        "extractVoice" => {
            api.write::<Value>(reqwest::Method::POST, "api/v1/plugins/tts/voices", &args)
        }
        "deleteVoice" => api.write::<Value>(
            reqwest::Method::DELETE,
            &format!("api/v1/plugins/tts/voices/{}", id(&args)?),
            &json!({}),
        ),
        "voiceAssets" => api.read::<Value>("api/v1/plugins/tts/assets"),
        "voiceModel" => {
            let id = id(&args)?;
            api.write::<Value>(
                reqwest::Method::POST,
                &format!("api/v1/plugins/tts/models/{id}"),
                &json!({"remove":args["remove"]}),
            )?;
            api.read::<Value>("api/v1/plugins/tts/assets")
        }
        "preview" | "saveVoice" => {
            let config: Config =
                serde_json::from_value(args["config"].take()).map_err(|_| ApiError::Response)?;
            let draft = config.draft(
                args["key"].as_str().unwrap_or_default(),
                args["clear"].as_bool().unwrap_or_default(),
            );
            if action == "preview" {
                PLAYER.preview(api.clone(), draft);
                Ok(Value::Null)
            } else {
                Ok(json!(api.write::<Config>(
                    reqwest::Method::PUT,
                    "api/v1/plugins/tts",
                    &draft
                )?))
            }
        }
        "play" => {
            PLAYER.article(api.clone(), id(&args)?.to_owned());
            Ok(Value::Null)
        }
        "pause" => {
            PLAYER.toggle_pause();
            Ok(Value::Null)
        }
        "stop" => {
            PLAYER.stop();
            Ok(Value::Null)
        }
        "status" => match PLAYER.status() {
            Status::Failed(message) => Ok(json!({"failure":message})),
            state => Ok(json!({"state":format!("{state:?}")})),
        },
        "connections" | "connect" | "logout" | "disconnect" | "import" | "queue" | "push"
        | "cancel" => exchange(api, action, args),
        _ => Err(ApiError::Response),
    }
}

fn exchange(api: &Api, action: &str, mut args: Value) -> Result<Value, ApiError> {
    // Serialize identity changes with writes, never with local navigation.
    let mut session = SESSION.lock().map_err(|_| ApiError::LocalData)?;
    match action {
        "connections" => {
            let journal = sync::profiles(api)?;
            let current = session.as_ref().map(|(_, p)| &p.id);
            let pending = journal
                .intents
                .iter()
                .filter(|i| {
                    Some(&i.profile_id) == current
                        && matches!(i.status, IntentStatus::Ready | IntentStatus::Unknown)
                })
                .map(|i| json!({"id":i.id,"url":i.url,"status":i.status}))
                .collect::<Vec<_>>();
            Ok(json!({"profiles":journal.profiles,"current":current,"pending":pending}))
        }
        "connect" => {
            if session.is_some() {
                return Err(ApiError::Conflict);
            }
            let Value::String(secret) = args["secret"].take() else {
                return Err(ApiError::Unauthorized);
            };
            let (remote, name) = Api::login(
                args["address"].as_str().unwrap_or_default().trim(),
                args["login"].as_str().unwrap_or_default().trim(),
                Zeroizing::new(secret),
            )?;
            let profile = sync::connect(api, &remote, name)?;
            *session = Some((remote, profile));
            Ok(Value::Null)
        }
        "logout" => {
            if let Some((remote, _)) = session.take() {
                remote.logout()?;
            }
            Ok(Value::Null)
        }
        "disconnect" => {
            let profile = id(&args)?;
            if session.as_ref().is_some_and(|(_, p)| p.id == profile) {
                return Err(ApiError::Conflict);
            }
            sync::disconnect(api, profile)?;
            Ok(Value::Null)
        }
        _ => {
            let (remote, profile) = session.as_ref().ok_or(ApiError::Unauthorized)?;
            if args["profile"].as_str() != Some(&profile.id) {
                return Err(ApiError::Unauthorized);
            }
            match action {
                "import" => return Ok(json!(sync::import(api, remote, &profile.id)?)),
                "queue" => sync::queue_push(api, &profile.id, id(&args)?)?,
                "push" => sync::push_pending(api, remote, &profile.id)?,
                "cancel" => sync::cancel_intent(api, &profile.id, id(&args)?)?,
                _ => return Err(ApiError::Response),
            }
            Ok(Value::Null)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_command_contract_survives_restart_without_a_server() {
        let directory = tempfile::tempdir().unwrap();
        let api = Api::isolated(directory.path().into()).unwrap();
        let open = dispatch(&api, "open", json!({})).unwrap();
        assert_eq!(open["feeds"], json!([]));
        assert_eq!(open["preferences"]["theme"], "System");
        let prefs = json!({"theme":"Dark", "language":"English"});
        dispatch(&api, "preferences", prefs.clone()).unwrap();
        let sub = dispatch(&api, "subscribe", json!({"url":"https://example.org/feed"})).unwrap();
        assert!(sub["feedId"].is_string());
        assert!(sub["subscriptionId"].is_string());
        let entries = dispatch(
            &api,
            "entries",
            json!({"feed":sub["feedId"],"search":"rust"}),
        )
        .unwrap();
        assert_eq!(entries["items"], json!([]));
        assert_eq!(
            dispatch(&api, "entry", json!({"id":"../auth"})),
            Err(ApiError::Response)
        );
        let api = api.restart(directory.path());
        let open = dispatch(&api, "open", json!({})).unwrap();
        assert_eq!(open["preferences"], prefs);
        assert_eq!(open["feeds"][0]["feedId"], sub["feedId"]);
        dispatch(&api, "remove", json!({"id":sub["subscriptionId"]})).unwrap();
        assert_eq!(dispatch(&api, "feeds", json!({})).unwrap(), json!([]));
    }
}
