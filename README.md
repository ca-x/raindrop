# Raindrop

Raindrop 是使用 Rust、Axum、SeaORM 和 React 构建的自托管 RSS 阅读器。它提供安全的 Feed 抓取与正文清洗、分类管理、未读与收藏状态、Feed 内搜索、批量已读、键盘导航、响应式阅读界面，以及 SQLite、PostgreSQL、MySQL 三种数据库支持。生产 Web 界面会嵌入单个 Rust 可执行文件。

另有独立的 [Raindrop 原生阅读器](desktop/README.md)（[下载 0.4.0 正式版](https://github.com/ca-x/raindrop/releases/tag/raindrop-desktop-v0.4.0)）：NSH 0.11.1 + TypeScript / TSX + nsh-ui，不使用 WebView，本地阅读无需外部服务或 Docker；支持中英文与浅色、深色、跟随系统主题。桌面版本独立使用 `raindrop-desktop-v*` tag，当前不等同于 Web 全功能版。

## v0.9.2

- Web 端朗读插件改用内置弹窗确认删除，调整后端和模型列表，修复小屏下外观设置横向溢出、AI Provider 名称被挤压的问题。[完整发布说明](docs/releases/v0.9.2.md)

## v0.9.0

- 文章朗读新增 Mili TTS 和 NeuTTS Mini 1。可在后端列表切换默认引擎、在线管理模型、用已获授权的录音提取私人音色。原有 OpenAI 兼容配置保留。
- 原生阅读器 0.4.0 支持本机模型管理。[运行时安装](docs/tts.md) · [完整发布说明](docs/releases/v0.9.0.md)

## v0.8.5

- 刷新订阅时，纯文本长文章不再重复清洗或扫描图片。带有 HTML 标记的文章仍会检查图片来源、数量和尺寸。
- 升级 RSS 解析器和 Web 构建依赖。现有实例可直接升级，无需迁移数据库。[完整发布说明](docs/releases/v0.8.5.md)

## v0.8.4

- 正文段落应用阅读设置里的字体和字号，标题下集中显示来源、作者和发布时间。
- 触屏上的阅读设置移到正文滚动区域下方，浏览时文字和链接都可完整露出。
- 文章列表向辅助技术标明当前打开的文章。登录和首次设置页减少重复文案。[完整发布说明](docs/releases/v0.8.4.md)

## v0.8.3

- 在列表里直接点星标即可留待稍后阅读，文章保留原来的已读状态。
- 正文末尾显示当前列表的下一篇标题。Web 端按空格翻页，到文末再按一次就能继续读。手机上可以直接点标题。
- 清空未读或收藏后，可以从空列表查看全部文章。原生桌面预览 0.2.3 同步支持列表收藏、文末续读和窄窗口位置恢复。[完整发布说明](docs/releases/v0.8.3.md)

## v0.8.2

- 未读计数改用现有索引按范围统计，订阅较多或历史较长时，来源列表加载更快。升级无需数据库迁移。
- 阅读队列为未读标记预留固定位置。搜索无结果时可以直接清除关键词，朗读时能看到播放或暂停状态。设置导航支持方向键、Home 和 End。
- 首次设置和登录会将焦点移到需要填写的字段。原生桌面预览 0.2.2 增加分区设置、窄窗口来源导航和订阅内搜索指引。[完整发布说明](docs/releases/v0.8.2.md)

## v0.8.1

- 新增文章朗读插件，Web 与原生桌面端均可使用 OpenAI 兼容的语音 API；文章工具栏提供朗读、暂停/继续和停止图标。
- 支持独立配置 API 地址、加密密钥、模型、音色和语速，可用尚未保存的配置真实试听；音色由用户选择，包含 Edge 音色示例及自定义语音 ID。
- 长文章逐段朗读，停止或切换文章会取消后续请求；新增用户隔离、配置修订校验、并发与音频大小限制。详见[文章朗读配置](docs/tts.md)。

## v0.7.0

- 当前订阅的刷新与编辑统一放到文章列表标题栏的「…」菜单，左侧只保留添加与全局设置；添加按钮在鼠标静止时更克制，悬停、键盘聚焦与触摸端保持清晰可见。
- 新增「插件 → MCP 接入」，外部 AI 可通过 Streamable HTTP 只读访问当前账户的订阅、文章列表和正文，无需配置 AI Provider。
- 支持命名 token、30/90/365 天有效期、最近使用时间与撤销确认；明文仅创建时显示一次，服务端只保存摘要。无有效 token 时不开放访问。
- 详见 [MCP 接入与安全边界](docs/mcp.md)。升级会自动添加 token 表，不改变已有订阅、阅读状态或插件配置。

## v0.6.6

- AI Provider 默认支持 HTTP/HTTPS、公网、局域网、内部域名、localhost 与 IPv4/IPv6，无需配置网络白名单。
- 模型获取、总结、翻译和总结追问使用相同的网络规则；HTTPS 证书验证、连接固定、超时和响应大小限制继续生效。
- 自定义 DeepLX 翻译服务也支持 HTTP/HTTPS 内网地址，连接测试和实际翻译使用相同规则。
- 旧 Provider 白名单配置不再影响访问，已有 Provider 和加密凭据可继续使用。

## v0.6.5

- 修复纯文本、行内排版和混合段落的文章翻译只显示标题、不显示正文译文的问题；清除翻译后保留原文结构。
- 兼容忽略 system 或结构化输出参数的 AI 网关，在模型消息中明确任务与 JSON schema，并支持完整 JSON 代码块；继续拒绝缺字段、附加说明和不完整结果。
- 总结按实际 RSS 内容的信息量生成，避免把短摘要扩写为缺乏来源的长篇要点；更新 prompt 版本以重新生成当前结果。
- 支持管理员用 `RAINDROP_PROVIDER_TRUSTED_ENDPOINTS` 精确信任自托管 HTTPS Provider 的 RFC 1918 / ULA 地址，模型获取、总结和 OpenAI 翻译共用规则，默认保持公网限制。

## v0.6.4

- 修复带 `xml-stylesheet` 处理指令的 RSS/Atom 源无法解析的问题，兼容带或不带 XML 声明和 UTF-8 BOM 的源。
- 修复 OPML 导入、退订和后台刷新并发时的源状态错误，保证自动刷新与孤立数据清理正常运行。
- 服务关闭时结束阅读页实时事件连接，避免打开阅读页后正常退出一直等待。
- 修复 AI Provider 和备份目标的 IPv6 地址识别，保持内网地址访问限制。
- 修复 WebDAV 和 S3 网关地址中的转义路径被重复编码，并拒绝异常的 S3 分页响应，避免备份循环等待。
- 密码哈希损坏时返回服务错误，避免误报账号或密码错误。

## v0.6.3

- 启动时显示与阅读布局一致的加载骨架，文章加载改用段落占位，减少等待时的突兀感。
- 统一导航、工具栏和浮层的明暗层次，按钮增加轻微受光和按压反馈，输入框呈现内凹质感。
- 优化弹窗、手机来源抽屉与低频页面切换，键盘操作和日常文章选择保持即时响应。
- 磨砂与柔和阴影开关同时约束浮层和遮罩，关闭装饰阴影后仍保留选中与拖放提示。
- 适配减少动态效果、减少透明度和高对比偏好，保留手机触控区域、键盘焦点与现有阅读排版。
- 补齐 TLS 握手、证书解压与网络依赖的安全修复，更新正文清洗规则，保留 DeepL 翻译和三种数据库支持。

## v0.6.2

- 修复 AI 总结和翻译等待模型响应时被 10 秒底层读取限制提前中断的问题；在既有 90 秒传输总预算内等待非流式结果，保留连接和响应体空闲限制。
- AI 任务状态和结果读取遇到临时网络故障时自动退避重试，失败后可重新读取，避免重复提交模型任务；任务失败时可直接进入插件设置。
- 打磨设置布局：窄屏自动显露当前分区，跨断点保留设置及草稿，统一面板间距和控件外框高度；字号重置与输入框对齐，分区说明独立成行。
- 修正设置弹窗内容与外框高度不一致造成的底部空白；保存操作保持可见，键盘操作即时响应，减少动态效果时取消位移动效。
- 资料校验失败时聚焦首个无效字段，保留已输入的内容，便于直接修改。
- 将 Argon2 密码计算移到有并发上限的阻塞任务中；客户端取消请求后仍保留运行中的计算名额，避免占用异步服务线程或突破资源限制。
- 刷新历史和孤立通知改为按批删除，保留事务、每批 100 条限制和删除时的租约/状态复查，减少数据库往返；继续保护近期、活动、已领取、重试及未知事件。

## v0.6.1

- 正文改用参考 [Jhey Tompkins 曲线滚动条](https://codepen.io/jh3y/pen/zxOJdEe) 的 SVG 滚动条，滑块在文章开头和结尾沿弧线转弯，随阅读进度即时移动。
- 滑块与轨道适配浅色、深色、跟随系统以及纸张、米黄、灰色正文配色，支持系统高对比模式与减少动态效果偏好。
- 修复深色界面搭配浅色正文时，段落误用界面文字颜色导致对比不足的问题。
- 支持点击轨道、拖拽滑块、滚轮和键盘导航；窗口、字号和正文高度变化时自动更新，短文隐藏滚动条，切换文章保留阅读位置。

## v0.6.0

- 新增独立「外观」设置页，浅色、深色、跟随系统均有缩略图与保存前预览；个人资料和视觉设置不再混在一起。
- 磨砂与柔和阴影可分别开关，按账户保存在数据库中，重启后保留；不支持滤镜或偏好减少透明度时自动回退实色背景。
- 保留现有纸张、米黄和灰色阅读配色，新增真实配色样张；阅读面与界面主题独立，深色界面也可保持纸白正文。
- 保留键盘焦点与清晰边框，为低频指针操作添加轻量反馈，支持减少动态效果和手机布局。
- 自动迁移旧数据库与首屏主题缓存，不重置已有主题、字号、自定义字体或阅读颜色；修复首屏主题脚本被当成 HTML 返回的问题。
- 修复发布审计发现的 Zod 依赖告警，并保留可选 Tambo 的旧推理事件兼容。

## v0.5.0

- 官方 AI 插件改为 Rust 原生 crate，随 Cargo 自动构建并静态集成，由 Rutis 管理依赖、启停与取消；不再需要 WASM target 或额外运行时。
- 升级保持插件 installation ID、用户配置、授权、KV 与任务/结果历史；交互开关存入用户隔离的数据库，带 schema 版本与修订号，关闭、重启和升级均不重置。
- 可选接入自托管 Tambo，默认关闭；在阅读侧栏按需加载对话、要点卡片与折叠问答，发送前明确披露文章上下文与目的地。
- Tambo 请求经同源鉴权代理，服务端绑定当前用户、隔离项目密钥，保留 CSRF、并发与流大小限制；不可用时不影响阅读、摘要和翻译。
- 原生官方插件属于可信代码，不提供 WASM 级沙箱；保留 broker 授权、预算、截止时间和输出校验，不开放第三方原生代码加载。

## v0.4.22

- AI 接入改为「连接服务 → 选择模型」渐进式设置，保留已有 Provider 的直接编辑；插件页提示可选能力与下一步。
- 摘要开关、风格与输出长度按需展开，保存后就地反馈，关闭摘要不会在重开插件时被意外开启。
- 模型列表获取支持取消、超时和安全大小限制，区分鉴权、限流等错误；获取失败仍可手动填写模型，输入不会丢失。
- 兼容带 `/v1`、`/v1beta` 的网关基础地址，避免重复追加 API 版本；DNS、连接、读取和整体获取过程均有等待上限。
- 后台刷新改为紧凑状态与按需详情；新文章提示使用固定高度，不自动插入当前列表。仅为偶发指针操作增加轻量过渡，键盘操作即时响应，并尊重减少动态效果设置。

## v0.4.21

- 设置的「阅读」页可选择衬线、无衬线或已上传的自定义字体，支持调整字号和恢复默认。
- 默认阅读正文从约 17px 调大到 20px，字号可在 85%–130% 之间调整。
- 阅读时可用 `+` / `-` 放大、缩小文本，`0` 恢复默认，也支持 Ctrl/Cmd 组合键；设置会自动保存，输入框和弹窗内不会误触。

## v0.4.20

- Provider 支持删除和修改接口类型，修改类型会保留已保存的凭据，删除后仍可关闭 AI 或切换翻译服务。
- 修复已保存或未启用的 Provider 获取模型失败的问题，获取时使用当前填写的类型和地址，无需重复输入凭据。
- Provider 设置重新分组，补充删除确认、明确的错误提示和手机布局，修改连接信息后自动取消旧请求。
- 修复 MySQL 数据库迁移回滚失败的问题。

## v0.4.19

- 修复刷新记录和闲置事件无限积累的问题：保留最近 7 天诊断记录，后台分批清理过期数据。
- 新增「设置 → 数据库」，显示真实存储占用与文章总数，支持后台压缩和回收空间，关闭设置后仍继续执行。
- 新增可选的 RSS 已读文章自动清理，默认关闭。开启后可设置保留天数，保护所有用户的未读、收藏及带 AI 处理记录的文章，并防止刷新时重新导入已清理文章。
- 清理每批处理 100 条并释放写连接；阅读使用独立连接，VACUUM 期间写入可能短暂等待。详见[数据库维护说明](docs/database-maintenance.md)。

## v0.4.18

- 减少大量订阅和长期刷新历史带来的加载开销，连续刷新通知会合并处理，避免反复读取整个列表。
- 文章列表遇到临时网络或服务端错误时会自动重试，后台恢复后可继续翻页，已有内容和阅读位置保持稳定。
- 来源栏底部集中显示刷新状态，快捷键说明可按需展开，长订阅名称和文章加载失败提示更清楚。
- 设置界面与备份数据按需加载，减少打开阅读器时的请求；设置下载失败时仍可继续阅读。

## v0.4.17

- 重新整理设置与订阅弹窗的标题区、底部操作区和滚动焦点预留，桌面与移动端都保持稳定间距，键盘焦点不再容易被固定操作栏遮挡。
- 阅读器空状态新增统一的线性图标和明确操作入口，队列与文章占位调整为稳定居中；深色正文链接增加非颜色提示，提升辨识度与无障碍表现。
- 设置分区切换和 AI 模型列表加载使用轻量、可打断的状态过渡，并在减少动态效果偏好下自动退化为纯透明度反馈。

## v0.4.16

- 设置与订阅弹窗的底部操作区统一增加边距，按钮不再贴近窗口边缘；窄屏下操作仍保持可点击间距。
- AI Provider 支持从 OpenAI、Anthropic 和 Gemini 的标准模型目录获取模型，提供加载、空结果和失败反馈；模型凭据仅用于本次请求。

## v0.4.15

- Reader 不再等待浏览器 IndexedDB 缓存完成后才发起网络请求；缓存较慢或被占用时，服务端首批内容仍会立即显示。
- 缓存晚于服务端响应到达时不会覆盖权威数据；订阅分页在首批快速呈现后使用更大批次完成后台校准，减少大量 RSS 的往返次数。
- 订阅来源树缓存分组、未读总数和选中来源查找只在对应数据变化时重新计算，大量订阅下滚动和阅读状态更新更顺畅；长来源树由浏览器按需绘制并保持稳定行高。

## v0.4.14

- 阅读正文新增随滚动同步的阅读进度，离开顶部后工具栏以轻阴影自然浮起，回到顶部后自动收拢层次。
- “显示新文章”会使用可打断的原生平滑滚动回到队首；减少动态效果偏好下保持瞬时，键盘翻页与高频导航继续不加动画。
- 主次按钮补充轻量表面阴影和按下内凹反馈，阅读字体与主题选项也会即时响应按压。

## v0.4.13

- 新增沉浸式阅读：来源栏与文章队列自动隐藏，左右边缘悬停或聚焦即可临时唤回，正文始终保持原位。
- 完善全键盘阅读：支持 `F`、`Escape`、`[`、`]`、`Space`、`Shift+Space` 与 `O`，并避开输入框、原生控件和输入法组合状态。
- 优化阅读浮层、焦点恢复与中等宽度布局，适配减少动态效果和减少透明度偏好；同步修复前端依赖审计与发布检查。

## v0.4.12

- 大量订阅会逐页加载并立即显示，单个 Feed 刷新完成后通过实时事件独立校准；列表在后台同步或部分请求失败时仍可继续浏览和操作。
- 文章队列先显示首批结果，滚动到底部时继续分页加载；新到文章保留在待合并区域，不会打乱当前阅读位置。
- 来源栏和文章队列补充低干扰进度、明确重试与未读筛选，刷新状态、未读计数和空状态更紧凑清晰。

## v0.4.11

- 修复订阅源行尾“全部已读”钩在未读计数暂时为零或尚未校准时无法点击的问题；操作会使用服务端最新快照，避免漏掉刚到达的未读文章。

## v0.4.10

- 修复批量标记为已读在提交后仍长时间等待的问题；当前列表会立即更新，未读数与分类关系在后台校准，快照之后到达的文章仍保持未读。

## v0.4.9

- 修复阅读器缓存可能保存带查询凭据的 Feed 与文章网址；缓存现在只保留恢复列表所需字段，并在切换账号或退出时跨标签页失效。
- 后台校准只在订阅和当前队列同时成功后刷新缓存有效期；搜索结果、未确认操作和过期请求不会覆盖完整队列或已提交状态。

## v0.4.8

- 阅读器会按用户缓存订阅、分类和最近来源的文章队列；重新打开页面时先恢复可用内容，再由服务端结果在后台增量对齐，弱网失败也不会清空已有列表。
- 订阅站点图标改为私有缓存并在过期窗口后台更新，减少重复打开页面时的批量拉取与图标闪现。

## v0.4.7

- 修复 CPU 忙碌时插件运行超时可能被后续清理回调覆盖为通用异常的问题，确保超时分类稳定且不会偶发误报。

## v0.4.6

- 修复 SQLite 部署在启动或后台任务繁忙时，文章队列偶发加载失败、重开后恢复的问题。
- 升级前端路由、HTML 清洗与插件运行时依赖，修复已披露的上游安全问题。

## v0.4.5

- 编辑订阅时可以直接修改 Feed 地址；更换来源会保留订阅名称、分类与排序，并安全切换到新来源的内容和刷新状态。
- 来源树中的订阅支持拖放到分类或“未分类”，拖动目标、保存中与结果状态均有明确反馈；分类选择器继续作为键盘和触屏操作入口。

## v0.4.4

- 修复 S3 与 WebDAV 目标实际保存成功后，前端因时间字段格式不匹配而误报失败、列表不显示，随后同名重试又提示冲突的问题；已有目标会在升级后正常显示。
- 备份目标、计划与历史记录统一使用 RFC 3339 时间；“计划”页可选择一个或多个已启用目标立即手动备份，也可继续保存定时计划。

## v0.4.3

- 自定义正文字体新增 TTF 与 OTF 支持，原有 WOFF2 继续可用；上传、存储和浏览器加载会按字体格式正确处理。
- 每个订阅在来源列表中新增快速全部已读操作，无需先切换订阅；确认时按最新快照处理，之后到达的文章仍保持未读。

## v0.4.2

- 登录界面改为独立的 `/login` 页面；未登录、退出登录与会话失效都会同步更新地址，登录完成后进入阅读器首页。
- S3 与 WebDAV 新增目标表单使用统一字段槽位，同一行的输入框、说明文字和列宽保持对齐；Path-style 开关改为更清晰的整列布局。
- 来源侧栏、RSS 文章列表与设置页补充清晰的悬停、按压、选中和键盘焦点状态，并在浅色、暗色与三档密度下保持稳定层级。
- 设置、登录与插件说明改为功能性文案；正文排版保持不变，来源、队列、设置和正文滚动条改为低干扰样式。

## v0.4.1

- 左侧来源树按紧凑、均衡、宽松三档分别收紧订阅行高与图标尺寸，桌面端减少无效留白，触屏设备继续保留 44px 可点击区域。
- 修复添加订阅完成后再次打开管理窗口仍显示上一次 Feed 地址的问题；当前流程返回 URL 时仍可继续编辑原地址。

## v0.4.0

- 新增独立订阅备份模块：可配置多个 S3 与多个 WebDAV 目标，同一次手动或定时任务可以跨类型多选并分别记录结果。
- 备份使用标准明文 OPML，包含订阅与分类；远端目标支持按数量和天数独立清理，任务记录保留最近一周，访问凭据继续加密保存且不回显。
- 设置页改为固定图标导航与独立内容滚动，新增关于/版本页，字体删除收敛为紧凑图标操作。
- 添加订阅完成后自动关闭管理窗口，选中订阅可显式执行快照安全的全部已读。

## v0.3.9

- 阅读队列标题改为当前来源名称，并显示当前可见文章数；正文标题下补充作者与相对发布时间，浏览上下文更清楚。
- 队列与正文重新梳理信息层级和阅读密度，桌面端与移动端截图同步更新为真实 RSS 内容。
- 选区操作、AI 侧栏、设置与订阅页签加入克制的短动效，并为减少动态效果偏好保留柔和过渡。
- 生产构建会跟踪 Web bundle 内容摘要，前端资源变化后 Rust release binary 会自动重新嵌入最新界面。

## v0.3.8

- DeepLX 全文翻译新增默认开启的渐进模式，标题和段落完成后立即显示；后续请求失败时保留已经完成的译文。
- 修复来源树全部展开后无法滚动到最后的问题，底部订阅现在可以完整显示和操作。
- 来源树悬停与选中状态使用不同颜色，嵌套订阅不会继承父级的选中背景。
- AI Provider 类型明确提供 Claude / Anthropic Messages、OpenAI Responses、OpenAI Chat Completions 和 Google Gemini，新增 Provider 默认使用 OpenAI Responses。

## v0.3.7

- 选中正文后在选区末端显示轻量翻译按钮；桌面端拖选释放即可操作，移动端复用系统长按选区并在选区稳定后显示 44px 触控按钮。
- 查词或段落翻译只在点击浮动按钮后发起，右键恢复浏览器原生菜单；结果浮层从触发点居中展开，并在窄屏保留安全边距。
- 修复分类名称的文字基线与来源树按钮触控区域，分类图标、名称和计数在桌面与移动布局中保持稳定对齐。

## v0.3.6

- 修复翻译请求进行中无法切换文章或打开其他页面的问题；耗时网络请求不再进入 React transition，阅读导航始终即时响应。
- 选中正文后右键会在指针附近直接打开浮动翻译框，不再使用单行输入框或菜单式二次触发。
- 短文本自动查词并可在浮层内切换为翻译，段落选区自动直接翻译；关闭浮层、切换动作或离开文章时会取消过期请求。
- 新增受认证保护的选区翻译接口，复用用户保存的 OpenAI 或 DeepLX 配置，并限制文本长度、并发、速率和执行时间。

## v0.3.5

- 设置页改为更宽的个人、阅读和插件分区，支持编辑昵称与登录邮箱，移动端也能完整浏览表单。
- 插件管理改为 AI Provider、AI Assistant 与翻译三个独立入口；Provider 只管理连接，AI Assistant 专注摘要、归纳与要点提炼。
- 新增独立翻译插件，支持 OpenAI 与 DeepLX；DeepLX API Key 可选、按用户加密保存，也可通过 Base URL 的 `{{apiKey}}` 路径占位符传递。
- OpenAI 翻译内置通用、技术、文学、学术、商务和新闻社媒六套专家 Prompt，并支持自定义 Prompt 与整篇文章分批翻译。
- 阅读器支持仅译文、原文加译文、悬停显示和左右对照四种模式，并提供选中文本查词。
- 点击未读条目打开正文时会立即同步为已读，列表状态、未读数量和服务端记录保持一致。
- 分类名称、图标和未读数保持同一基线，文章显示相对更新时间；正文图片使用稳定占位并通过同源代理加载，减少滚动时的跳动和闪烁。
- 正文显示工具条补齐 44px 触控目标、8px 间距和键盘焦点反馈，桌面悬停与触屏展开各自使用合适的交互方式。

## v0.3.4

- 来源栏的 `+` 只负责添加订阅、分类与 OPML；选中 Feed 后使用独立编辑按钮查看真实 Feed 地址，并修改名称、分类或删除订阅。
- 正文显示控制改为底部按需工具条：桌面端靠近正文底部时出现，触屏设备通过小型入口展开，字体与正文主题使用独立级联菜单。
- 正文图片在稳定占位中短暂淡入，加载失败仍保留固定错误框，减少阅读过程中的尺寸跳动。
- 关闭状态的字体与主题 Popover 不再误判为活动弹窗，J/K/N/P/M/S 快捷键保持可用。

## v0.3.3

- 订阅、分类和 OPML 集中到同一个管理入口，当前订阅会分别显示真实 Feed 地址与网站地址。
- 分类行图标与名称保持同一基线，文章列表新增相对更新时间，长标题和多语言内容更容易扫读。
- 字体与字号调整移到正文浮动工具栏，设置页新增用户私有的 WOFF2 字体上传与删除，每位用户最多保存 8 个、单个最大 5 MiB。
- 图片代理支持 AVIF，正文图片使用稳定尺寸占位；滚动、切换布局或加载失败时不再反复收缩、闪烁。
- 收紧正文行宽、标题层级和段落节奏，滚动条与浮动工具栏改为更低干扰的阅读样式。

## v0.3.2

- Docker 多架构发布改为 amd64 与 arm64 原生 runner 并行构建，移除耗时超过两小时的 QEMU Rust release 编译，再合并并校验多架构 manifest。
- Docker builder 固定使用镜像自带的 Rust 1.94.0 toolchain，避免生产构建额外安装 Clippy 等无关组件。

## v0.3.1

- 阅读器恢复经过清洗的远程图片，优化长内容与滚动条，并在正文末尾提供“打开原文”。
- 新增个人、阅读、插件与订阅设置；支持正文字体、配色、字号、工具栏快捷缩放和链接打开方式。
- AI 移入插件管理并支持总开关；SQLite 安装自动创建持久化 Provider key，首次启动即可添加 Provider。
- 来源树、工具栏、弹窗和 Feed 管理采用更紧凑的阅读器结构，安全代理并显示站点 favicon，支持修改订阅名称、分类、打开站点和删除订阅。

## v0.3.0

- 新增用户级 AI Provider 管理，支持 Anthropic Messages-compatible、OpenAI Responses、OpenAI Chat Completions-compatible 和 Google Gemini，credential 仅写入且加密保存。
- Reader 新增手动摘要与翻译 sidecar，任务执行、轮询和失败重试均不阻塞原文，关闭或切换后保留正文与滚动位置。
- 官方签名 `raindrop.ai-content@1.0.0` 通过统一 Provider broker、当前 artifact identity 和类型化结果合同执行，未配置 keyring 时保持惰性。
- bootstrap 管理员配置与 Web 设置统一为密码只要求非空；生产部署仍建议使用密码管理器生成强密码。

## 界面预览

### 文章朗读（Web）

以下是新朗读设置在桌面与手机浏览器中的实际界面，使用演示数据。音色由用户手动选择，也可填写自定义语音 ID；不是原生桌面程序截图。

![Web 朗读设置：独立 API 配置与云扬音色选择](docs/assets/screenshots/speech-settings-web-light.png)

![手机深色模式：手动选择 Edge 或 OpenAI 音色](docs/assets/screenshots/speech-voices-mobile-dark.png)

### 原生客户端（Linux）

以下是 2026-12-26 在 Linux 运行 0.3.0 客户端的真实窗口，使用独立资料库订阅 Rust Blog，未连接 Raindrop 服务端。界面由 NSH 0.11.1 原生渲染，非 WebView。见[性能对比和本机验证](docs/native-reader-checks.md)。

中文 · 浅色（1200 × 800）：订阅、文章列表和正文并排，支持在列表直接收藏。

![Raindrop Desktop 原生桌面端：中文浅色阅读界面](docs/assets/screenshots/native-desktop-light-zh.png)

English · Dark：语言与主题即时切换，不重置搜索或当前阅读位置。

![Raindrop Desktop native reader in English with dark theme](docs/assets/screenshots/native-desktop-dark-en.png)

窄窗（390 × 790）：单栏阅读，返回文章列表。这是 Linux 窄窗口，不是 Android 真机截图。

![Raindrop 窄窗阅读](docs/assets/screenshots/native-desktop-narrow.png)

外观设置在本机自动保存，支持简体中文 / English、跟随系统 / 浅色 / 深色；无需配置远端即可使用。

![Raindrop Desktop 原生外观与语言设置](docs/assets/screenshots/native-desktop-settings.png)

本地资料库独立运行；可选服务器仅用于手动导入或发送订阅地址，**不同步文章、阅读状态、分类或 AI 配置**。详见 [桌面能力与限制](desktop/README.md) 和 [数据库与恢复设计](docs/desktop-storage.md)。

### Android 客户端（Android 15 模拟器）

安装 NSH 0.11.1 双架构 CI 测试包，首次离线打开，联网订阅 Rust Blog，阅读并收藏后强制停止进程；打开飞行模式再次启动，列表和正文仍可读。下面是模拟器截屏，不是桌面缩放或 ARM 真机实测。[复测记录](docs/native-reader-checks.md)

<p>
  <img width="30%" src="docs/assets/screenshots/rss-android-boot.png" alt="断网首次打开：从一个订阅开始">
  <img width="30%" src="docs/assets/screenshots/rss-android-cold.png" alt="飞行模式重启后，已读和收藏保留">
  <img width="30%" src="docs/assets/screenshots/rss-android-offline.png" alt="Android 离线阅读 Rust Blog">
</p>

### v0.7.0：订阅操作与 MCP 接入

当前订阅操作收进文章列表「…」菜单；以下为新版生产构建的自动化测试场景，使用演示订阅数据。

![当前订阅的刷新和编辑位于文章列表菜单](docs/assets/screenshots/reader-subscription-actions.png)

MCP 插件支持独立命名凭据、有效期、最近使用与撤销。截图使用临时测试账户，明文 token 已隐藏，测试结束后凭据撤销。

![MCP 接入：只读权限与 token 管理](docs/assets/screenshots/mcp-desktop.png)

<p align="center">
  <img src="docs/assets/screenshots/mcp-mobile.png" width="390" alt="移动端 MCP 凭据管理，无需悬停即可查看和撤销">
</p>

### Web 阅读视图

桌面端同时呈现来源、文章队列和正文；移动端收敛为专注阅读视图。以下截图来自本地 `v0.4.0` 实例实际订阅并刷新 `https://www.ithome.com/rss/` 后的界面。

![Raindrop 桌面阅读器：来源、文章队列与正文三栏视图](docs/assets/screenshots/reader-desktop.png)

<p align="center">
  <img src="docs/assets/screenshots/reader-mobile.png" width="390" alt="Raindrop 移动端文章阅读视图">
</p>

当前 binary 会随 Cargo 自动构建并静态链接官方 Rust 插件 `raindrop.ai-content@1.0.0`，由 Rutis 管理类型化服务与生命周期，并验签内嵌的构建输入清单。完成设置后，进程会把 installation 幂等同步到数据库；旧 installation 原地更新 ABI 与构建摘要，用户配置、授权、KV 和已有结果不会被删除。插件属于可信原生代码，不是隔离沙箱；不支持第三方动态库加载。SQLite 和交互式设置会在数据目录中创建持久化 `provider-secret.key`；显式配置 `RAINDROP_PROVIDER_SECRET_KEYS` 时始终优先使用配置的可轮换 keyring。用户可以在“设置 > 插件”中管理 Anthropic Messages-compatible、OpenAI Responses、OpenAI Chat Completions-compatible 和 Google Gemini Provider，AI Assistant 负责摘要与归纳，独立翻译插件负责 OpenAI 或 DeepLX 全文翻译与查词。Provider Credential 和 DeepLX API Key 均只写入、按用户加密保存，不会从 API 或界面回读；摘要与译文都不替换原文，关闭、切换或执行失败不会阻塞阅读。内置 MCP 接入供外部 AI 只读访问阅读数据，使用独立 token 管理；AI 内容插件调用外部 MCP 的 transport、自动入队、Feed 生命周期投递和第三方插件分发仍是后续工作。

### 可选 Tambo 交互阅读

默认不连接 Tambo，也不加载其 SDK。管理员先部署支持 v1 API 的自托管 Tambo，并在其中独立配置模型和项目密钥，然后为 Raindrop 配置：

```bash
RAINDROP_TAMBO_URL=http://tambo:3001/api
RAINDROP_TAMBO_API_KEY=your-self-hosted-project-key
```

两项必须同时设置，也可在 `config.toml` 中使用 `tambo_url`、`tambo_api_key`。环境变量优先；URL 不能带凭据、query 或 fragment。项目密钥只留在服务端，浏览器通过同源会话代理访问；现有 Provider 密钥不会复制给 Tambo。保持现有 `connect-src 'self'`，无需放宽 CSP。

用户在“设置 > 插件 > AI Assistant”中启用“交互阅读”，打开文章侧栏后还需点击“开始对话”。只有发送消息时才向已披露的服务提交当前文章标题和最多 12,000 字符正文，不提供其他文章、账户数据或工具执行权限。模型只能输出文本和预先注册的安全卡片，不执行 HTML 或模型代码。停止、关闭或切换文章会取消当前交互；正常阅读、摘要和翻译独立运行。

开关由后端保存在现有 `plugin_kv`，按 installation 与用户隔离，文档带 `schemaVersion: 1`，保存时使用修订号 CAS 防止并发覆盖。关闭功能、停用插件、重启或更新均不删除配置，Tambo 服务暂时移除后仍保留 opt-in；更改摘要设置不会覆盖交互开关。新 ABI/构建摘要会使旧 invocation snapshot 与结果缓存过期，但不删除原有任务和结果历史。

备份插件配置需要备份 Raindrop 数据库；Provider 密钥还需要原有 keyring 或 `provider-secret.key`。现有 OPML 导出/备份只覆盖订阅，不包含插件配置。会话历史位于自托管 Tambo，需单独备份其数据库。部署前请查阅 Tambo 官方自托管指南，不依赖其托管云服务。

## 环境要求

- Rust 1.94.0，仓库中的 `rust-toolchain.toml` 会选择该版本。
- 原生插件在同一 workspace 中构建，无需 WASM target、Go 编译器或独立插件进程。
- Node.js 26.4.0 和 npm 12.0.1。

仓库提交了 `Cargo.lock` 与 `web/package-lock.json`。安装前端依赖时禁用依赖脚本，并使用 `npm ci` 保持锁文件不变。

## 交互式 SQLite 首次启动

先构建生产 Web 资源和 release binary：

```bash
npm --prefix web ci --ignore-scripts
npm --prefix web run build
cargo build --release --locked
mkdir -p data
chmod 700 data
./target/release/raindrop
```

终端会输出一次性 setup token。打开 `http://127.0.0.1:8080`，输入该 token，保留向导默认的 `sqlite://data/raindrop.db?mode=rwc`，再创建管理员。向导完成后会写入 `data/config.toml`，同一进程随即进入登录状态。

setup token 只应出现在受控终端中。不要把它写入命令行参数、截图、日志收集或工单。若在完成设置前重启，旧 token 会失效，新进程会生成新的 token。

## 环境托管初始化

`.env.example` 包含安全的本地默认值和明确的秘密占位符。Raindrop 不会自动读取 `.env`，可以由 shell、容器平台或服务管理器注入变量。

```bash
cp .env.example .env
${EDITOR:-vi} .env
mkdir -p data
chmod 700 data
set -a
. ./.env
set +a
./target/release/raindrop
```

启动前必须替换 `RAINDROP_BOOTSTRAP_ADMIN_PASSWORD` 占位符。数据库没有用户时，完整的 `RAINDROP_BOOTSTRAP_ADMIN_USERNAME` 和 `RAINDROP_BOOTSTRAP_ADMIN_PASSWORD` 会创建首位管理员。创建成功后，应从部署环境中删除整组 `RAINDROP_BOOTSTRAP_ADMIN_*` 变量；只保留用户名会被视为不完整配置。已有用户不会被完整的 bootstrap 变量覆盖。

SQLite 会在数据目录中自动创建独立的 `provider-secret.key`，无需额外变量即可在“设置 > 插件”中添加 Provider。PostgreSQL/MySQL 环境托管部署应注入 `RAINDROP_PROVIDER_SECRET_KEYS`；显式配置也用于多实例共享和密钥轮换。完整格式、轮换和备份规则见 [AI Provider 运维合同](docs/ai-providers.md)。

变量、TOML 字段、优先级、反向代理和数据库说明见 [配置文档](docs/configuration.md)。

## Docker

官方 amd64 / arm64 镜像内置 Mili 和 NeuTTS 2.0.1 运行时依赖，无需额外挂载。首次使用请由管理员在「文章朗读」下载模型，数据保存在 `/data/tts`。NeuTTS 组件适用独立许可，商用有限制，详见[朗读指南](docs/tts.md)。

镜像内的进程以 `10001:10001` 运行，监听 `0.0.0.0:8080`，数据目录固定为 `/data`。运行镜像不包含 Node.js、npm、Cargo、rustc 或源码。

本地构建镜像：

```bash
docker build --tag raindrop:dev .
```

本地普通 binary 和镜像使用公开、确定性的 development 签名根，并在启动内容 runtime 时明确记录该模式，只适合开发和 CI smoke。正式 tag binary 与 Docker 发布必须使用受保护的官方 seed，不能回退到 development 签名。

正式发布始终推送到 `ghcr.io/ca-x/raindrop`。以下示例使用 `latest`，生产部署也可以改用完整版本标签或 `sha-<commit>` 标签。

### 使用设置向导

不传 `RAINDROP_DATABASE_URL` 时，容器保留 Web 设置向导。命名 volume 会保存 SQLite、配置和后续数据：

```bash
docker volume create raindrop-data
docker run --detach \
  --name raindrop \
  --restart unless-stopped \
  --publish 127.0.0.1:8080:8080 \
  --volume raindrop-data:/data \
  ghcr.io/ca-x/raindrop:latest
docker logs raindrop
```

从受控终端读取一次性 setup token，再打开 `http://127.0.0.1:8080`。向导默认的 `sqlite://data/raindrop.db?mode=rwc` 在容器中解析为 `/data/raindrop.db`。能够读取 Docker 日志的人也能看到尚未使用的 setup token，应限制 daemon、日志平台和运维账号的访问。

宿主机目录挂载必须允许 UID/GID `10001:10001` 写入。普通 Docker 环境可以先准备目录：

```bash
sudo install -d -o 10001 -g 10001 -m 0700 /srv/raindrop
docker run --detach \
  --name raindrop \
  --publish 127.0.0.1:8080:8080 \
  --volume /srv/raindrop:/data \
  ghcr.io/ca-x/raindrop:latest
```

rootless Docker 或启用 user namespace remap 时，宿主机 UID 映射由 Docker 配置决定，优先使用命名 volume。

### 使用环境变量初始化

环境托管部署可以通过只允许管理员读取的 env 文件连接 SQLite、PostgreSQL 或 MySQL。容器内 SQLite 应使用 `/data` 下的绝对路径：

```dotenv
RAINDROP_PUBLIC_URL=https://rss.example.com
RAINDROP_DATABASE_URL=sqlite:///data/raindrop.db?mode=rwc
RAINDROP_BOOTSTRAP_ADMIN_USERNAME=admin
RAINDROP_BOOTSTRAP_ADMIN_PASSWORD=CHANGE_ME_WITH_A_STRONG_PASSWORD
```

也可以把数据库 URL 改为外部 PostgreSQL 或 MySQL。不要把 env 文件提交到仓库：

```bash
sudo chmod 600 /etc/raindrop/raindrop.env
docker run --detach \
  --name raindrop \
  --restart unless-stopped \
  --publish 127.0.0.1:8080:8080 \
  --env-file /etc/raindrop/raindrop.env \
  --volume raindrop-data:/data \
  ghcr.io/ca-x/raindrop:latest
```

首位管理员创建成功后，从 env 文件中删除整组 `RAINDROP_BOOTSTRAP_ADMIN_*` 变量并重建容器。反向代理终止 TLS 时，应设置浏览器实际访问的 `RAINDROP_PUBLIC_URL`，保留外部 `Host`，并只把容器端口暴露给代理。完整规则见 [Session cookie 与反向代理](docs/configuration.md#session-cookie-与反向代理)。

Docker healthcheck 和外部存活探针使用同一个无认证端点：

```bash
curl --fail --silent --show-error http://127.0.0.1:8080/api/v1/health/live
docker inspect --format '{{.State.Health.Status}}' raindrop
```

## 开发模式

后端 debug build 不嵌入 `web/dist`，根页面会提示使用 Vite。分别启动后端和前端：

```bash
npm --prefix web ci --ignore-scripts
mkdir -p data
cargo run
```

```bash
npm --prefix web run dev
```

打开 `http://127.0.0.1:5173`。Vite 会把 `/api` 请求代理到 `http://127.0.0.1:8080`，setup token 仍由后端终端输出。

中文和英文词条直接维护在 `web/src/shared/i18n/i18n.ts`，由 Lingui 运行时加载；当前不使用 PO catalog、宏提取或编译命令，因此不安装 Lingui CLI 工具链。

## Production single binary

release build 会在编译时嵌入 `web/dist`。构建完成后，运行环境不再需要 Node.js 或单独的静态文件服务器。

```bash
npm --prefix web ci --ignore-scripts
npm --prefix web run build
cargo build --release --locked
mkdir -p data
chmod 700 data
./target/release/raindrop --version
./target/release/raindrop
```

上面的本地命令生成 development-signed 内嵌组件。需要在受控环境手工构建官方产物时，先把一份无 padding URL-safe base64 编码的 32 字节 Ed25519 seed 写入 secret manager，再通过不回显的环境注入设置：

```text
RAINDROP_REQUIRE_OFFICIAL_PLUGIN_SIGNATURE=1
RAINDROP_OFFICIAL_PLUGIN_SIGNING_KEY_ID=raindrop-release-2026
RAINDROP_OFFICIAL_PLUGIN_SIGNING_SEED=<secret-manager injection>
```

seed 缺失、格式错误或 key ID 不匹配时构建会失败且不回显值。seed 不会进入最终 binary；binary 只包含组件、规范化 manifest、SHA-256、Ed25519 signature 和对应 public key。

默认数据目录和 SQLite URL 都相对于进程工作目录。服务管理器应固定 `WorkingDirectory`，或者同时配置绝对的 `RAINDROP_DATA_DIR` 与 SQLite URL。

## 发布产物

`v*` tag 必须与 `Cargo.toml` 中的包版本一致。仓库 secret `RAINDROP_OFFICIAL_PLUGIN_SIGNING_SEED` 必须保存无 padding URL-safe base64 编码的 32 字节 seed。tag workflow 会强制官方签名并构建五个平台归档：

- Linux amd64：`x86_64-unknown-linux-gnu`
- Linux arm64：`aarch64-unknown-linux-gnu`
- Windows amd64：`x86_64-pc-windows-msvc`
- macOS amd64：`x86_64-apple-darwin`
- macOS arm64：`aarch64-apple-darwin`

每个归档包含 Raindrop 可执行文件、`README.md`、`LICENSE` 和 `.env.example`。GitHub Release 额外提供排序后的 `SHA256SUMS`。手工运行 binary workflow 只保留 GitHub Actions artifacts，不创建 GitHub Release。

Docker workflow 为 `linux/amd64` 和 `linux/arm64` 发布 GHCR 镜像，并附带 provenance 与 SBOM。官方 seed 只通过 BuildKit secret mount 进入单次 builder 进程，不作为 build argument、层、镜像环境变量或 artifact；每次发布还使用非秘密 cache epoch 避免 seed 轮换时复用旧签名层。配置 `DOCKERHUB_USERNAME` 和 `DOCKERHUB_TOKEN` 后，同一组标签也会发布到 `czyt/raindrop`。tag 发布包含原始 `v*`、完整 semver、`major.minor`、`latest` 和 `sha-<commit>` 标签。手工补发必须提供已经存在且与 `Cargo.toml` 版本一致的 `release_tag`，workflow 会从该 tag 的提交重新生成同一组标签。

## 测试

基础检查入口：

```bash
cargo fmt --check
cargo clippy --all-targets --all-features -- -D warnings
cargo test --all-features
npm --prefix web ci --ignore-scripts
npm --prefix web run astryx:check
npm --prefix web run typecheck
npm --prefix web run test:ci
npm --prefix web run build
cargo build --release --locked
```

Playwright 端到端测试会重新构建生产资源，运行 release embedded tests，构建 release binary，再启动临时实例完成设置、登录和响应式界面检查：

```bash
npm --prefix web run test:e2e:install-browser
npm --prefix web run test:e2e
```

本机已有 Chromium 时，可以避免下载浏览器：

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm --prefix web run test:e2e
```
