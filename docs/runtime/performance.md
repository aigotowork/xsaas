# 页面与请求性能

> [文档地图](../README.md) · [运行时](README.md)

性能由请求链路、数据寿命和浏览器复用共同决定。功能正确、构建通过或 Worker 上传体积下降，都不能证明已登录页面切换足够快。定位慢请求时先区分等待首字节、流式输出、浏览器处理和交互可用；再查调用次数、SQL、binding 往返、CPU 和执行区域。

## 设计与当前支持

下表描述当前源码的性能边界。准确协议由原生声明与相应领域文档拥有；本地验证与实际发布、线上采样是不同的证据层级。

| 层级 | 责任与寿命 | 当前实现与验证 |
| --- | --- | --- |
| 浏览器 HTTP 缓存 / CDN | 构建版本 URL 的 immutable 静态资源；上传媒体由 R2 与既有交付策略处理 | 保持内容变化时 URL 变化，不把业务 API 当静态库托管 |
| Service Worker | 同源、无 query、经过请求与响应双重检查的版本化 JS/CSS/字体；按发布隔离、容量有界 | 原生更新等待和离线已访问资源读取；首访已观察资产在 ready/control 后有界补入，排除 HTML/RSC/认证/API；见[浏览器缓存](browser-asset-cache.md) |
| 当前标签页 | 已 SSR 水合的 UI 会话、有限新鲜度的公开配置、进行中的读取 | 初次水合后不再重复拉完整会话；focus/visibility 合并正在执行的读取；退出/身份变更后拒绝旧响应，手动与提交后刷新保留明确语义 |
| 框架导航 | URL、预取与当前 document 内的路由缓存 | 复用 Vinext 的 Link/router，按页面用途选择预取。复杂连续任务可选既有[客户端工作区](rendering-and-navigation.md)，不因简单页面变慢就迁移全站路由 |
| 服务端只读 invocation | 同一次请求的身份 promise 与 D1 session，包括布局探测和实际渲染 | 不依赖 React cache 覆盖渲染之外的代码；不要跨用户/请求复用，不缓存 mutation；Action/native写后读取不得回到旧身份 |
| 权限与业务数据 | 原生 Better Auth、D1 主库会话、领域服务 | 合并相同事实读取，复用原生关联查询与纯策略；封禁、撤销、成员权限与首次工作区供应保持正确 |
| 公共 HTML / 内容 | 现有 edge HTML、KV 数据与版本化失效 | 命中、失效、传播和stale窗口沿用[边缘缓存](edge-caching.md)，不增加私有后台或会话响应缓存 |

浏览器保留的是已经允许该用户看到的 UI 状态，不是新的授权来源。后台操作每次仍独立授权。持久离线业务数据、离线写队列、完整离线页面和安装能力需要其各自的产品状态与冲突设计，不能由资产 Service Worker 自动推出。

## 一次读取的边界

React `cache` 只在支持的 React 渲染 dispatcher 中复用。普通 Worker HTTP、API/MCP、Server Action admission，以及框架直接调用组件的探测阶段，都不能仅凭一个 `cache(...)` 声明认定“本请求已去重”。Vinext 的 detached probe 还会重建其原生 requestCache；直接换成同名原生缓存也不证明跨阶段共享。

身份在一次只读请求中共享，应满足：

1. 相同已验证输入只读取一次，调用者共享进行中的 promise。
2. 请求退出后没有全局身份/租户残留；并发用户结果隔离。
3. 失败不当作匿名成功缓存；新请求读取当前权威状态。
4. mutation 与后续读取有明确失效边界，尤其是登录/退出、选团队、撤销会话、封禁、成员和角色变更。
5. 无会话的公共页面保留廉价路径，不为“统一初始化”强制读取 D1。

减少往返先从重复事实入手：native session/user 的重复验证、已有 owner 的重复读取、相同 membership 投影、已有 features 又被 provider helper 重取。需要先写入才能正确读取的首次供应保持顺序；独立读取才并行。不能用跨请求 KV 身份缓存或放宽一致性掩盖重复调用。

## Tracing 要回答的问题

[Tracing](tracing.md)定义稳定 span 和字段；性能审查在这些原生记录上回答有限场景的可判定问题：

| 问题 | 证据 |
| --- | --- |
| 一次页面是否重复鉴权？ | 按完整 native root trace 聚合 `app.auth.session.validate`，区分一次请求与多个页面/预取/Action |
| 查询次数为什么是这个数？ | 场景、身份/角色、工作区状态对应的 D1 binding 调用；调用预算来自真实业务路径与回归，不能给全站统一上限 |
| 查库慢还是 SQL 慢？ | binding span持续时间、SQL duration、rows read/write；累计包含并发和后台时不等于关键路径 |
| 代码在忙算还是等待？ | root CPU、wall time与binding；冷启动单独报告，缺字段不补成0 |
| Worker是否靠近数据？ | Worker执行colo与D1实际served_by_colo/region；配置Smart PlacementSUCCESS不是这一事实的替代品 |
| 页面到底何时完成？ | native root完成与浏览器responseEnd；`app.request`或handler返回Response可能早于流式完成 |
| 是否真的被覆盖？ | trace采样/完整性/角色人口/成功请求数、缺失字段和未覆盖场景。没有样本是未验证，不是通过 |

`pnpm perf:audit` 提供可执行审查入口，原生合同与负例回归由 `tools/trace-performance/` 拥有。CI 在不需要云凭据的 fork 中运行确定性检查；测试发布路径也执行性能单测和真实 D1 身份调用 fixture。线上采样审查用于发现实际退化，不替代真实 D1、鉴权和浏览器回归。默认输出脱敏指标与有限原因码，去除关联标识、token/cookie、认证正文、用户输入、URL 和 SQL。

围绕一次点击或流程的采集、浏览器请求与原生 invocation 关联，以及人/Agent 共用报告和查看器，见[场景运行与资源诊断](scenario-observability.md)。这层保留多个请求的边界，不把多个 trace 拼成虚构的服务端调用树。

## 变更与发布验收

在相同页面、locale、身份、角色与数据状态下比较，至少记录：

- 点击到有用内容、TTFB、响应完成；RSC streaming间隔不能全部算作下载。
- 编码传输字节与解码字节，当前页面实际收到的消息scope；客户端chunk与Worker模块分别计量。
- 每次invocation身份投影和D1调用数、前端初次/聚焦/导航请求数，区分真正消耗的预取与未使用请求。
- CPU、wall、SQL/binding时长与实际执行区域；缓存命中路径和应用之外的等待分开解释。
- 撤销/封禁/身份切换、租户隔离、写后读取、离线资产、发布更新与locale行为。

先以确定性调用次数与行为不变量阻止回归，再用同条件延迟对照衡量用户收益。网络环境变化或trace缺样不能靠延长超时、放宽预算和减少断言处理。实现者只跑受影响检查，最终组合源码由一个集成负责人验证；具体入口见[测试说明](../development/testing.md)。
