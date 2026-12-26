# Raindrop 0.3 原生阅读器验证记录

## 长文本解析

依赖升级时，`feedparser-rs` 0.7 默认在 Raindrop 的原始输入长度检查前处理 HTML，
原测试预期 `SanitizedContentTooLong`，却得到 `ContentTooLong`。保留解析器结构限制，
将正文清洗留给共享核心后，错误分类恢复，但一个边界测试仍花了三分多钟。

在同一 Linux x86_64 主机上依次运行下列单项测试，Rust 1.100.1，未优化测试构建，
计时取自测试程序本身，不含 Cargo 编译时间。两次均保留原断言且通过：

```text
# 0.7 解析选项修正后、清洗路径优化前
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 34 filtered out; finished in 209.83s
# ammonia 4.1.11 + 清洗后无标记文本快速路径
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 34 filtered out; finished in 0.88s
```

该用例包含 300,000 个 `&` 转义膨胀、4,097 字节图片说明和越界图片宽度。
约 **238 倍**是这一组输入的单次测量比值，不是整机、普通文章或相对旧发行版的提速承诺。
旧路径中 HTML 序列化和后续的图片元数据检查都消耗大量时间。现在仍先清洗，
只有确认序列化结果不含 `<` 后才跳过图片扫描和第二次属性处理，并检查转义后的字节数。
带标记的文章仍做图片来源、数量、说明和尺寸等检查。

在仓库根目录复测：

```sh
cargo test --locked --all-features --test feed_parse_sanitize \
  sanitizer_limit_errors_map_to_stable_feed_parse_categories -- --exact
```

## 本机阅读与持久化

使用独立应用目录启动 Linux 原生窗口，未配置 Raindrop 服务器。
粘贴 `https://blog.rust-lang.org/feed.xml` 后出现 10 篇文章；在第一篇按 `M`、`S`，
未读从 10 变为 9，收藏该篇。对同一个本机 SQLite 文件执行只读查询：

```sql
SELECT count(*) FROM subscriptions; -- 1
SELECT count(*) FROM entries; -- 10
SELECT read_override, is_starred, count(*) FROM entry_states GROUP BY 1, 2; -- 1 | 1 | 1
PRAGMA quick_check; -- ok
```

客户端只把订阅地址同步作为可选操作。`desktop/src/sync/tests.rs` 通过本机测试服务器验证：
上游不接受来自阅读器的文章与配置访问；丢失响应后可核对但不能重复创建，退订不在下次导入时复活。
这些测试不替代实际设备安装、播放或断电恢复验证。

关闭并重新启动原生程序，复查文章、未读数、收藏和主题后截图：
[中文三栏](assets/screenshots/native-desktop-light-zh.png) · [英文三栏](assets/screenshots/native-desktop-dark-en.png) · [单栏正文](assets/screenshots/native-desktop-narrow.png) · [本机设置](assets/screenshots/native-desktop-settings.png)。
这些是 Linux 窗口，不是手机或其它系统的安装验证。

## 交互回归

`cd desktop && nsh test App.test.tsx` 使用原生 headless runner 和模拟的 `Reader.command`：
首次添加订阅、快捷键和标记、窄屏返回、多源搜索、手动同步入口共 5 项通过。
打开同步页只读本机连接列表，不登录、不导入；多源查询在选定订阅前不请求文章。
真实 Rust 桥接、重启保留和远端访问限制另外由 `cargo test --locked --features standalone` 验证。

## 断网冷启动（Linux，NSH 0.11.1，2026-12-26）

关闭旧版应用，使用原资料库副本和新的 Linux 网络命名空间启动 0.3.0（`unshare -Urn`）。
此时只有未启用的回环接口，无外网路由，也无法连接宿主自己的 localhost。
切到英文深色模式，按 `J` 打开第二篇，使用 `M`、`S` 后关闭进程，再次断网启动，打开收藏夹和第二篇正文。
[第二次断网启动后的窗口](assets/screenshots/rss-offline.png)中，未读从 9 减到 8，两篇收藏均保留。

```text
$ ip -brief link
lo               DOWN           00:00:00:00:00:00 <LOOPBACK>
$ ip route get 1.1.1.1
RTNETLINK answers: Network is unreachable

# 对重启后的资料库执行上文的只读查询，分别为文章总数、(已读, 收藏, 条数)、订阅数和校验结果
entries: 10
state: [(1, 1, 2)]
subscriptions: 1
SQLite quick_check: ok
```

## 线上订阅源与增量刷新（2026-12-26）

对 IT 之家公开 RSS 使用临时 SQLite 资料库、生产抓取与去重逻辑，第一次抓取 60 条，
第二次请求服务方返回 304，不新增重复文章。条数和状态随订阅源变化，并非固定断言。

```text
# 复测命令：RAINDROP_LIVE_RSS_SMOKE=1 cargo test --locked --all-features --test live_rss_ithome -- --ignored --nocapture
live RSS observation date=2026-12-26 count=60 first_status=SUCCESS second_status=NOT_MODIFIED second_http=Some(304) new_on_refresh=0
test ithome_feed_securely_ingests_and_deduplicates ... ok
```

## 从上一版升级（Linux x86_64）

现场下载 [0.2.3 预览版](https://github.com/ca-x/raindrop/releases/tag/raindrop-desktop-v0.2.3)，
校验 Linux x86_64 ZIP 的 SHA-256 为 `674c37df9ab8acfe843c00b302b782327d24c101dbdde7595008e9f1aca05428`。
在独立目录中用 0.2.3 添加 Rust Blog 并将首篇设为已读和收藏。退出、备份资料库，
在隔离网络中用原目录的副本启动 0.3.0（`7d07446`，Linux 调试构建，NSH 0.11.1）。两次查询均为 1 个订阅、10 篇文章、1 篇已读并收藏，`quick_check` 均为 `ok`。

| [0.2.3，NSH 0.4.0](assets/screenshots/rss-previous-023.png) | [0.3.0 候选，NSH 0.11.1](assets/screenshots/native-desktop-light-zh.png) |
|---|---|
| ![升级前](assets/screenshots/rss-previous-023.png) | ![断网升级后](assets/screenshots/native-desktop-light-zh.png) |

## NSH 0.11.0 → 0.11.1 首篇可见时间（2026-12-26）

分别下载两次主分支 CI 的 Linux x86_64 便携 ZIP（非 tag 构建）。在同一台机器、同一个 1200 × 800 X11 窗口环境下，
用 `unshare -Urn` 隔离网络，每次复制同一份 0.2.3 资料库（1 个订阅、10 篇文章）。两版各预热一次，然后交替先后顺序，各启动 12 次。
从创建进程前开始用单调时钟计时，每隔约 5 ms 读取一次列表首行的标题与摘要区域（左上角 241,143，245 × 43 像素），
直到完整匹配预热时该区域的像素；两版的目标像素一致。每次启动均为新进程，系统缓存已预热。

| 构建 | 中位数 | 范围 | 首行出现时 RSS 中位数 |
| --- | ---: | ---: | ---: |
| [0.11.0 · 3cecec2](https://github.com/ca-x/raindrop/actions/runs/51936838691/job/160579867695) | 157.6 ms | 133.2–186.7 ms | 136,360 KiB |
| [0.11.1 · 7d07446](https://github.com/ca-x/raindrop/actions/runs/51943352732/job/160600677571) | 147.2 ms | 125.9–173.2 ms | 136,436 KiB |

```text
0.11.0 ms: 173.4 133.2 141.8 146.9 149.1 163.0 148.2 152.2 167.6 170.0 163.6 186.7
0.11.1 ms: 153.5 125.9 168.3 147.2 142.0 132.3 173.2 147.2 147.1 169.7 151.9 137.6
```

本轮中位数相差 10.4 ms，样本区间重叠，常驻内存基本持平。这只反映这台机器加载小型本地资料库的表现，不包括网络抓取，也不能推断所有设备都更快。

## Android 15 模拟器（NSH 0.11.1，2026-12-26）

使用 [CI 的 Android 开发包](https://github.com/ca-x/raindrop/actions/runs/51943352732/job/160598880263)
（`7d07446`，调试证书，不是正式签名的 Release 附件）。`aapt` 显示应用版本 0.3.0，
最低 API 26，目标 API 36，包含 arm64-v8a 和 x86_64。本次运行平台为 AOSP API 35 x86_64、1080 × 2256。

1. `adb install` 返回 `Success`。飞行模式下打开，直接进入[添加订阅](assets/screenshots/rss-android-boot.png)。
2. 恢复网络，输入 `https://blog.rust-lang.org/feed.xml`，打开首篇，标记已读、收藏，系统返回键回到列表。
3. `adb shell am force-stop io.github.cax.raindrop`，开启飞行模式，关闭 Wi-Fi 与移动数据，路由表为空。
4. 再次启动，进程 PID 由 1776 变为 2190。首篇[已读与收藏](assets/screenshots/rss-android-cold.png)保留，能打开[离线正文](assets/screenshots/rss-android-offline.png)，[订阅栏](assets/screenshots/rss-android-sources.png)显示 9 篇未读。
5. 保持飞行模式，在收藏中搜索 `Announcingzzz`，[没有结果](assets/screenshots/rss-android-notfound.png)；删去 `zzz`，[首篇重新出现](assets/screenshots/rss-android-searchmatch.png)。

```text
$ adb shell am start -W -n io.github.cax.raindrop/com.longbridge.nsh.AppActivity
Starting: Intent { cmp=io.github.cax.raindrop/com.longbridge.nsh.AppActivity }
Status: ok
LaunchState: COLD
Activity: io.github.cax.raindrop/com.longbridge.nsh.AppActivity
TotalTime: 433
WaitTime: 440
Complete
```

以上是单次 Android Activity 的启动计时，不是完成加载的耗时，也不代表真机性能。
