## Raindrop Desktop 0.4.0 正式版 · 本地优先 RSS 阅读器

打开后直接添加 RSS / Atom 地址。不需要账户、Docker 或 Raindrop 服务端。旧版桌面用户请先退出程序、备份本机资料库，再替换应用。

- 新增朗读后端列表、模型下载与删除、Mili 中文朗读及 NeuTTS 私人音色提取。模型与音色保存在本机。NeuTTS 需另装 2.0.1 运行时，Android 和 Intel Mac 暂无对应官方运行时。[安装与许可](https://github.com/ca-x/raindrop/blob/main/docs/tts.md)
- 原生界面改用 NSH 0.11.1、TypeScript / TSX、nsh-ui 与 Kubai 图标，无 WebView。宽窗口三栏，窄屏逐级返回。
- 在列表收藏，在文末续读。支持订阅内搜索、已读、朗读、中英切换和明暗主题。
- 连接服务器只用于手动交换订阅地址，不再导入分类或 AI 参考，不再编辑远端朗读配置。文章、阅读状态和偏好留在本机。发送前请核对链接中的私人令牌。

### 选择附件

- Linux：`x86_64-unknown-linux-gnu` 或 `aarch64-unknown-linux-gnu`，需要 GTK 4.14+、ALSA，解压运行 `raindrop-desktop`。
- Windows：`x86_64-pc-windows-msvc`，解压运行 `raindrop-desktop.exe`。
- macOS 14+：Apple Silicon 选 `aarch64-apple-darwin`，Intel 选 `x86_64-apple-darwin`。
- Android 8+：`android.apk`，支持 arm64-v8a 和 x86_64。签名证书 SHA-256：`34e569dc56631e01b4b6ed3f4ea60e556274742d2134f9bcf289fba12ef8714f`。

请核对 `SHA256SUMS`。桌面附件为便携 ZIP，未做 Windows 发行签名或 macOS 开发者签名与公证。不是 Web 完整功能版，也不提供自动双向同步。

[安装与使用](https://github.com/ca-x/raindrop/blob/main/desktop/README.md) · [升级对比、离线截图与性能实测](https://github.com/ca-x/raindrop/blob/main/docs/native-reader-checks.md)

**English:** Native local-first RSS reader for Linux, Windows, macOS and Android. Start with a feed URL, no server required. Optional sync exchanges only feed URLs on your request. Download the ZIP for your CPU or the signed Android APK. Back up your library before upgrading.
