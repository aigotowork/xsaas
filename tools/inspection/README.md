# Inspection 开发接入

为 SaaS/Vinext 和设计工作台提供可选的组件、源码、命名 Hook 状态与渲染反馈。工程 adapter 在 [vite.ts](vite.ts)，中央 HTTP/WS 服务独立部署；[任务与实际验证](../../.controller/inspection-integration/task.md)记录本次安装。它与 Worker 的运行追踪、setup 的资源检查是不同用途。

## 同一服务与管理平台

中央域名的 `/` 提供工具链 `apps/workbench`「检查与反馈工作台」；Feedback / Context API、原生 Inspection HTTP / WebSocket 由同一服务提供。`products/inspection-central` 只负责这套应用和固定 Workbench 资产的发行，本地启动与服务器部署使用相同契约和界面。

| 职责 | 所属 |
| --- | --- |
| 反馈正文、讨论、材料、处理声明和人工核对 | Feedback 公共领域能力 |
| 当前页面、组件来源、可观察状态、技术 Issue / Review | Inspection 公共领域能力 |
| 反馈、材料、在线检查与保存历史的统一导航 | 工具链 Workbench |
| 地址、存储、Origin、HTTP/WS、进程与发行 | 共同服务和 central 发行 |
| 主应用、设计工作台和 setup 的消费接入 | 本目录 adapter 与各工程入口 |

所有消费者显式连接同一服务；当前 xsaas 使用同一个 Project / Feedback space。开发机上的源码 broker 负责可信源码访问与实际 Document 批准，不创建第二套资源后台。设计系统工作台和 setup 向导仍承担各自的产品任务，其观察与反馈流入中央平台。

共享 Feedback token 只授予明确的服务 actor 权限；原生 Inspection 使用独立项目凭据和短期票据，不能从该 token 推导 operator 权限。反馈处理核对、技术 Issue 状态和 Runtime 在线状态保持各自领域语义。部署事实与真实验收见[部署记录](../../.controller/inspection-integration/deployment.md)。

| 入口 | 接入方式 |
| --- | --- |
| `pnpm dev` | `framework: "vinext"`，在框架浏览器入口和 React renderer 之前安装 Runtime；服务端/RSC 状态仍由原应用日志与追踪负责 |
| `pnpm run design-system:workbench` | 普通 Vite 的受认证入口；真实共享源码和工作台组件一起提供来源，保留原主题与草稿交互 |
| `pnpm run setup:ui` | 浏览器扩展连接中央 Feedback/Context，针对实际页面记录反馈；结构化执行结果继续使用 `SetupReport` / fd 3，避免采集向导的凭据输入和环境值 |
| 生产 Worker / 离线工作台 HTML | adapter 在 `build` 立即返回空插件列表；无需外部工具和私有文件 |

## 本地配置

使用 Node 24.21+。完整保留外部工具发行及其运行依赖；源码消费从工具链 `capabilities/inspection/vite-plugin/README.md` 的公开入口与受信任开发宿主合同进入，安装在仓库外独立目录。本模板不固定个人路径、不默认增加运行依赖。`INSPECTION_PLUGIN_ENTRY` 指向该安装的 `@dancingai/vite-plugin` 公开 ESM 入口。启用时 adapter 同时校验入口、配置及其 realpath 均在仓库外；指回仓库的 symlink 拒绝，外部安装内部的 symlink 仍可使用。此守卫不证明插件的传递导入域，不能替代静态分析的完整性证据。

在私有 `.env` 中选择工具链的公开插件入口和仓库外配置；以下路径是占位，复制模板时使用自己的安装位置：

```dotenv
INSPECTION_PLUGIN_ENTRY=/absolute/inspection-install/node_modules/@dancingai/vite-plugin/dist/index.js
INSPECTION_APP_CONFIG=/absolute/private/inspection/app.json
INSPECTION_WORKBENCH_CONFIG=/absolute/private/inspection/workbench.json
INSPECTION_CLIENT_CONFIG=/absolute/private/inspection/client.json
INSPECTION_ADMIN_CONFIG=/absolute/private/inspection/admin.json
```

shell 环境优先于 Vite 的 `.env.<mode>.local` / `.env.<mode>` / `.env.local` / `.env`。只有被选 surface 的配置非空才启用，删去对应变量可恢复普通开发；错误的显式配置会报错，不降级到未认证连接。所有变量仅为本地输入，配置定义和生成的 `.env.example` 可发现它们；setup 不同步这些值到 Worker 或 GitHub。

也可以仅保存插件入口，按次启用一个开发入口：

```sh
INSPECTION_APP_CONFIG="$HOME/.config/xsaas/inspection/app.json" pnpm dev
INSPECTION_WORKBENCH_CONFIG="$HOME/.config/xsaas/inspection/workbench.json" pnpm run design-system:workbench
```

安装后的本机配置、公网状态与实际验证见[任务记录](../../.controller/inspection-integration/task.md)。选择按次启用时，只需在 `.env` 保存插件入口；将两个配置路径也写入 `.env` 则持续启用对应入口。

管理员为实际 Origin 签发 JSON，字段是工具链原生 `RemoteDevelopmentConfiguration`：`serverOrigin`、`runtimeServerUrl`、`clientServerUrl`、`projectId`、`reviewSessionId`、`origin`、`runtimeCredential`、`clientCredential`。中央地址示例为 `https://inspection.example.com`；WS 分别为 `wss://inspection.example.com/runtime` 和 `/client`。文件与批准 socket 必须在仓库外的私有目录：

```sh
chmod 700 "$HOME/.config/xsaas/inspection"
chmod 600 "$HOME/.config/xsaas/inspection/"*.json
pnpm dev
# 或 pnpm run design-system:workbench
```

Starter 的 host/client/admin 端口由应用 manifest 分别声明为 4310/4311/4312，工作台使用 `http://127.0.0.1:5184`。hostname、端口和协议都须与签发文件及中央 allowlist 精确相符；本地 Vite 固定端口且不允许 CORS。不要把文件放入源码根、把凭据放进 VITE_/NEXT_PUBLIC_ 或浏览器 URL。

## 批准当前页面与查看反馈

打开中央服务首页，在“服务连接”中输入部署方给出的 Feedback 访问令牌，即可进入反馈和材料。进入“检查”时，使用该服务为中央页面 Origin 单独签发的 clientCredential；本机当前文件为仓库外 inspection/central-editor.json。两个入口使用同一个 Project 映射，访问令牌不能替代原生凭据。项目初始化、Origin 配置和凭据签发属于服务端运维命令，不在浏览器内保存 operator secret。

打开实际页面后，页面和终端会给出随机 Document ID。核对该页面、角色、Origin 和 Project，再在另一个终端运行工具链自带的批准脚本：

```sh
# 用当前工具链的脚本路径替换 PLUGIN_DIR；不是把命令加入 PATH 的前提。
node "$PLUGIN_DIR/scripts/approve.mjs" "$HOME/.config/xsaas/inspection/starter-workbench.sock" list
node "$PLUGIN_DIR/scripts/approve.mjs" "$HOME/.config/xsaas/inspection/starter-workbench.sock" approve runtime ACTUAL_DOCUMENT_ID
```

Socket 按 `<app>-<surface>.sock` 隔离，例如 starter 的 host 使用 `starter-app.sock`，客户端与 Admin 分别使用 `starter-client.sock`、`starter-admin.sock`。目标应用、源码 include 和私有配置从同一应用上下文读取，生产构建不加载插件。每次刷新/入口替换需要批准新的 Document；默认等待窗口 15 秒，超时后刷新页面重新核对。不要从列表无条件批准所有页面。退出开发服务释放 Runtime/broker；长期凭据仅在可信 Node 中用于换取一次性票据。原生项目凭据默认 24 小时有效，重启不续期；到期由管理员使用原项目明确 `rotate` 并安全替换配置。

观察器在 React renderer 之前安装；初始身份计时等待真实 DOM 与认证应用入口就绪，动态编译耗时不应被当作组件身份失败。应用导入失败或就绪后仍无身份会明确失败，不通过延长超时掩盖。首次 Vite 依赖预构建可能触发整页重载，新的页面需要重新批准。预构建稳定后再核对当前页面的 Document，不复用上一个页面的 ID。源码标记和 Hook map 可以独立于浏览器 sourcemap 工作；当前外部插件会产生部分缺失 sourcemap 的警告，不能据此声称浏览器断点位置全部准确。SaaS 自有组件依赖的 custom Hook 若无法完整展开，也会明确返回 source-map-incomplete；外层 observed 不代表已取得有效 Hook 值，不能猜测位置或关闭诊断。

浏览器扩展从工具链当前 MV3 发行目录加载，在可信 Settings 中填中央 HTTPS 地址与部署方提供的 Feedback token。中央必须允许实际扩展 ID 对应的 `chrome-extension://...` Origin。共享 token 仅访问 Feedback/Context；实时 Runtime 检查保留独立的项目角色与票据。扩展尚未安装或 ID 不匹配时，HTTP 连通不代表浏览器接入完成。

## 适配边界

现有 JSX/组件无需增加 wrapper；插件以 sourceRoot 对齐项目来源，发出开发期 use-site 身份、Hook map 和样式线索。第三方内部源码、闭包、RSC 状态、缺少源码关联的动态组件、跨时刻截图与状态均不能当作完整可恢复快照。组件操作和人工反馈写入仍需明确选择；先读原始结果处理未知写入，不自动重发。

默认不启用网络正文采集。设计反馈记录保留场景、实际操作、预期/观察、组件/源码与缺失信息；浏览器测试和已有 axe 检查验证交互与可访问性，截图设计判断继续遵循 [UI 读图规则](../../docs/development/visual-review.md)。

部署端由用户管理的 Tunnel 终止 HTTPS，Node 在 8822 提供 HTTP，使用 `publicOrigin` 校验公网 Host。运行一个 SQLite writer，数据与私有配置按当前实例管理；远端实际版本、验收及运维入口见[部署记录](../../.controller/inspection-integration/deployment.md)。

从内网直接探测服务时保留该 Host，健康检查不要求 Feedback token；业务接口按各自协议认证：

```sh
curl -H 'Host: inspection.example.com' http://127.0.0.1:8822/health
```
