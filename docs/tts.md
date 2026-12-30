# 文章朗读（TTS）

`raindrop.tts` 是随应用编译的独立原生插件，Web 和原生桌面端共用协议、
配置校验和文章分段逻辑；不会替换 AI 摘要/翻译插件或更改它的 ABI。

## 选择朗读后端

在设置的「文章朗读」列表中选择后端，下载需要的模型，选择音色后试听。点击「保存并设为默认」才会改变文章使用的后端。每个后端分别保留上次保存的模型、音色和语速。旧配置默认使用 OpenAI 兼容接口。

Web 的本地合成在 **Raindrop 服务器** 上运行，不向外部语音 API 发送正文；原生客户端在本机独立运行。模型不会随应用自动安装。管理员可在列表下载或删除共享模型；下载从 GitHub Pages 或 ModelScope 获取固定文件，大小和 SHA-256 校验通过后才安装。删除会影响使用该模型的所有用户，请先切换默认配置。

- [Mili TTS](https://github.com/kevinzhow/mili-tts)：中文，下载苏晴、林溪、陆川中的任一音色即可，可选 Yomi 多音字模型。不支持从短录音即时生成新音色。
- [NeuTTS Mini 1](https://huggingface.co/neuphonic/neutts-mini-1)：安装下述运行时、主模型和解码器后，可用中英文预置音色，语速固定 1。提取私人音色还需下载音色编码器。请仅使用有权使用的单人 WAV（2–20 秒、最多 5 MiB），选择录音语言，填写音色名称和准确原文后确认授权。提取后请试听再保存。每用户最多 32 个音色。

### NeuTTS 运行时

**官方 Docker 镜像（amd64、arm64）已包含运行时、预置音色和文本数据。** 无需另装 Python 或设置环境变量。进入文章朗读设置下载模型即可；请持久化 `/data`。许可及第三方声明在镜像的 `/usr/share/licenses/neutts/`。

#### 非 Docker 部署与原生客户端

模型及运行时有独立的[许可和商用限制](https://github.com/neuphonic/neutts/blob/v2.0.1/LICENSE)，使用前请核对。Web 不下载或加载用户上传的原生库。管理员在运行 Raindrop 的机器上安装官方 2.0.1 wheel 中的原生库、`neutts-data/` 和 `voices/`，例如从仓库或发行包根目录执行：

```sh
python3 -m pip install --only-binary=:all: --no-deps --require-hashes \
  --target /opt/raindrop-neu -r docs/neutts-runtime.txt
export RAINDROP_NEUTTS_RUNTIME=/opt/raindrop-neu/neutts
```

将此变量加入服务或客户端的启动环境并重启。只能指向可信、不可由普通用户修改的绝对路径。运行时不需要 Python 进程。官方 wheel 支持 Linux x86_64 / ARM64、Windows x64、macOS ARM64，x86_64 需 AVX2 和 FMA。Android、Intel Mac 可选其他后端。

模型和按用户隔离的音色文件、名称及录音原文保存在数据目录 `tts/`，原始 WAV 不落盘。请限制目录权限并单独备份，数据库备份不包含这些文件。删除私人音色后如原先已设为默认，请重新选择并保存。

## OpenAI 兼容服务


在插件设置中开启文章朗读，填写兼容 OpenAI 的语音 API：

点击朗读后，当前文章的纯文本会逐段发送到你配置的语音服务，可能产生服务商费用。
不会自动合成其他文章。此后端需要网络。

- **API Base URL**：填写 API 根地址，例如 `https://tts.example.com` 或
  `https://tts.example.com/v1`，不要填写完整 `/audio/speech` 地址。
  仅接受 HTTPS 公网地址；拒绝重定向、私有地址和 DNS 解析到内网的目标。
- **API Key**：可填写服务所需的令牌；无鉴权服务可以不填。留空保留已保存的
  密钥，明确勾选清除才会删除。新密钥加密后存储，配置读取不会返回明文。
- **模型**：如 `tts-1`，以服务实际支持的模型 ID 为准。
- **音色**：由用户手动选择并保存。提供 Edge 云扬
  `zh-CN-YunyangNeural`、晓晓 `zh-CN-XiaoxiaoNeural` 和 OpenAI 音色示例，
  也可选择自定义并填写其他语音 ID。示例不代表所有服务都支持；不会按文章语言
  自动更换音色。OpenAI 的标准语音合成协议没有通用的音色目录接口。
- **语速**：0.25–4，实际能力取决于服务。

点击测试会用当前尚未保存的配置生成一段真实 MP3，可能产生服务商费用。
测试成功后保存配置。文章工具栏只显示朗读、暂停/继续和停止图标，含可访问名称；
触屏操作不依赖悬停。长文逐段合成；停止、切换文章、注销或离开视图会取消后续请求。
失败不会自动重新发送可能计费的请求。

语音 API 必须允许普通 API 客户端访问。如果 Cloudflare 等网关对 `/v1/*`
返回人机挑战 HTML，应在网关放行相应 API 路径；Raindrop 不会把挑战页当音频播放。

桌面端使用原生音频输出，不依赖浏览器、WebView 或外部播放器。无声卡或音频输出
不可用时会显示错误，仍可正常阅读。桌面资料库的朗读使用本地配置，保存在本地数据库。
原生客户端 0.3 起不再编辑远端语音配置。只有使用远程 API 时文本才会发送到指定的语音服务，
不会通过订阅地址同步上传到 Raindrop 服务器。

## 密钥与存储

配置按用户隔离，保存在 `tts_configs`，更新需要匹配当前 `revision`，防止多端
互相覆盖。API Key 使用现有 Provider 密钥环和独立的 TTS 加密用途。
SQLite/交互式设置会复用数据目录内的 `provider-secret.key`；托管部署可使用
`RAINDROP_PROVIDER_SECRET_KEYS`。密钥环不可用时不会退化为明文存储。
同步/备份数据库时应一并保留对应密钥环；密钥不写入音频 URL 或发布附件。

## HTTP API

所有路由均要求登录，PUT/POST/DELETE 另需 `x-csrf-token`。响应禁止缓存。

| 请求 | 用途 |
| --- | --- |
| `GET /api/v1/plugins/tts/assets` | 模型、运行时状态及当前用户音色 |
| `POST /api/v1/plugins/tts/models/{id}` | 管理员下载或删除（`remove` 布尔值） |
| `POST /api/v1/plugins/tts/voices` | `name/transcript/lang/wav/consent`，WAV 使用 Base64，语言 zh 或 en |
| `DELETE /api/v1/plugins/tts/voices/{id}` | 删除自己的音色 |
| `GET /api/v1/plugins/tts` | 当前用户配置，含 `hasApiKey`、`keyringAvailable` 和 `revision` |
| `PUT /api/v1/plugins/tts` | 保存 `backend/isEnabled/baseUrl/model/voice/speed/revision`；`apiKey` 可省略、为字符串或 null |
| `POST /api/v1/plugins/tts/test` | 同配置草稿加 `text`（最多 200 字符），返回 `audio/mpeg` 或本地 `audio/wav` |
| `POST /api/v1/plugins/tts/entries/{id}/plan` | 已授权文章的 `entryId/contentHash/chunks` |
| `POST /api/v1/plugins/tts/entries/{id}/speak` | 使用 `contentHash/chunkIndex` 合成一段音频 |

本地后端每段最多 120 字符。OpenAI 兼容上游使用 `POST audio/speech`，JSON 字段为 `model`、`voice`、`input`、
`speed`、`response_format: "mp3"`。每段至多 600 个 Unicode 字符，整篇最多
200,000 字符；音频每次最多 2 MiB，整个上游调用最多 90 秒。每用户同时 1 个、
全局同时 4 个请求；每用户每小时最多 512 次执行请求。配置变更或文章内容变化后，
旧的朗读计划返回 `TTS_CONFLICT`，需重新开始。服务端重新读取文章并验证访问权限，
客户端不能通过分段请求替换成任意文本。

## 开发测试

```sh
cargo +1.94.0 test --locked -p raindrop-tts
cargo +1.94.0 test --locked --test tts_api
npm --prefix web run test:ci -- src/features/speech
```

真实服务测试是显式忽略的 opt-in 测试，不会在普通测试或 CI 中读取真实密钥：

```sh
RAINDROP_TTS_LIVE_URL=https://tts.example.com \
RAINDROP_TTS_LIVE_TOKEN_FILE=/private/path/token \
RAINDROP_TTS_LIVE_VOICE=zh-CN-YunyangNeural \
cargo +1.94.0 test --locked --test tts_live -- --ignored
```

可额外指定 `RAINDROP_TTS_LIVE_AUDIO_FILE` 保存测试音频。不要把真实密钥、
含密钥的配置或现场数据提交到仓库。
