# Raindrop · 原生 RSS 阅读器 0.4.0

**不需要部署服务器，不用登录。** 选择「添加订阅」，粘贴 RSS 或 Atom 地址，回车确认。
设备直接抓取订阅，断网后仍可阅读已保存的文章、标记已读和收藏。抓新内容需要网络。
客户端独立于 Web 版发布，沿用 `raindrop-desktop-v*` 发布通道和原桌面资料库。

## 安装

从 [Raindrop Desktop 0.4.0 正式版](https://github.com/ca-x/raindrop/releases/tag/raindrop-desktop-v0.4.0) 依系统和 CPU 下载，使用同页的 `SHA256SUMS` 校验。仓库的 Latest 入口留给服务端。

| 系统 | 文件名标识 | 打开方式 |
| --- | --- | --- |
| Linux x64 / ARM64 | `x86_64-unknown-linux-gnu` / `aarch64-unknown-linux-gnu` | 解压运行 `./raindrop-desktop`，需 GTK 4.14+、ALSA 等运行库 |
| Windows x64 | `x86_64-pc-windows-msvc` | 解压运行 `raindrop-desktop.exe` |
| macOS 14+ Apple Silicon / Intel | `aarch64-apple-darwin` / `x86_64-apple-darwin` | 解压打开 `Raindrop Desktop.app` |
| Android 8+ ARM64 / x86_64 | `android.apk` | 使用系统安装器安装同一个 APK |

桌面压缩包不是安装器，没有自动更新；Windows 未做发行签名，macOS 未做开发者签名和公证。
Android 正式版签名证书 SHA-256：`34e569dc56631e01b4b6ed3f4ea60e556274742d2134f9bcf289fba12ef8714f`。不要将 CI 调试包当作发布包安装。

## 阅读与同步

- 宽窗口并排显示订阅、列表、正文；小屏点击左上方打开订阅，读完返回原列表。正文末尾可以接着读下一篇。
- `J` / `K` 切换文章，`M` 切换已读，`S` 切换收藏，`Ctrl/⌘ + F` 搜索，`Esc` 返回。搜索限定单个订阅；多个来源时先选一个。
- 设置支持中文和 English、浅色 / 深色 / 跟随系统。文章[朗读](../docs/tts.md)可在本机下载 Mili 和 NeuTTS 模型、提取 NeuTTS 音色。NeuTTS 另需安装运行时。仅选择远程 API 时会向语音服务发送文章文本。阅读无需配置朗读。
- 「设置 → 同步订阅地址」只在手动连接时启用。用 HTTPS 登录，选择导入，或逐个选中本机订阅、核对 URL 后发送。**订阅链接可能含有私人令牌。** 结果未知时只核对，不重复发送。本机退订不会删除远端订阅。
- 不同步文章、未读、收藏、别名、分类、语音和 AI 配置，不自动传播删除。远端密码和会话只留在内存中。Web 独有的管理、备份和 AI 功能不会因连接而启用。
- 同一资料库仅允许一个实例打开。升级前关闭旧版并备份应用数据目录；请勿直接指向服务端数据库。见[存储与恢复](../docs/desktop-storage.md)。

## Linux 实际窗口

![中文浅色](../docs/assets/screenshots/native-desktop-light-zh.png)
![English dark](../docs/assets/screenshots/native-desktop-dark-en.png)
![窄窗阅读（非 Android 真机）](../docs/assets/screenshots/native-desktop-narrow.png)
![本机设置](../docs/assets/screenshots/native-desktop-settings.png)

## 本地构建

界面使用 TypeScript / TSX、NSH 0.11.1、nsh-ui 和 Kubai 图标，不使用 WebView。
Rust 通过原生模块在后台调用进程内的共享核心，不启动 HTTP 监听器。Web 构建产物是核心构建脚本的输入，不用于客户端渲染。

在仓库根目录执行（Rust 1.100.1、NSH CLI 0.11.1、Node 26 / npm 12；Linux 还需 GTK 4 与 ALSA 开发包、pkg-config、Clang、CMake 和 Perl）：

```sh
npm --prefix web ci --ignore-scripts
npm --prefix web run build
cd desktop
nsh check
nsh build --release
nsh test App.test.tsx
cargo test --locked --features standalone
cargo run --locked --features standalone --release
```

Android 使用 SDK 36、NDK r27d、NSH Android 组件。在仓库根目录运行 `bash desktop/android.sh build` 仅生成开发包。发布流程单独签名并核对证书、权限和 ABI。

## English

Open the app, choose **Add feed** and paste a feed URL. No account, Docker or Raindrop server is required. Saved articles, read flags and stars stay on this device. In **Settings → Sync feed URLs**, you can import remote URLs or explicitly queue and review local URLs for upload. This is not two-way article sync. Check URLs for private tokens. Read-aloud uses the voice provider you configure on this device. Desktop packages are portable, unsigned archives; use the release-signed APK on Android.
