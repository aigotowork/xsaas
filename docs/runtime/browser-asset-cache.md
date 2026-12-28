# 浏览器资源缓存与离线应用

> [文档地图](../README.md) · [领域入口](README.md)

模板提供全站共用的静态资源 Service Worker。它复用已下载的 JS、CSS 和字体，适用于模板衍生的各类在线应用；目前不提供完整的离线应用或可安装 PWA。这里的 Service Worker 运行在用户浏览器中，与服务端的 Cloudflare Workers 是两个独立的运行环境。

## 接入与职责

| 环节 | 实现 | 职责 |
| --- | --- | --- |
| 生产构建 | [Vite 插件](../../packages/tooling/src/build/browser-asset-cache.ts) | 在客户端构建中产出根路径 `/asset-worker.js`，使用现有构建发布标识区分缓存 |
| 全站接入 | [RootShell](../../apps/starter/host/src/app/[locale]/_components/runtime/root-shell.tsx)、[BrowserAssetCache](../../apps/starter/host/src/app/[locale]/_components/runtime/browser-asset-cache.tsx) | 根布局挂载一次，在页面 load 后注册；ready 且控制页面后有界补入首访资源；要求生产环境、安全上下文和浏览器支持 |
| 缓存规则 | [policy.ts](../../packages/saas-client/src/runtime/assets/policy.ts) | 集中定义可缓存请求、响应、缓存名称前缀和容量上限 |
| 浏览器执行 | [worker.js](../../packages/saas-client/src/runtime/assets/worker.js) | 缓存优先读取、未命中时请求网络并按规则保留、更新时清理旧缓存 |

下图描述当前运行时行为；构建插件负责生成图中的 Service Worker 脚本。

```mermaid
flowchart TD
  A[根布局在页面加载后注册] --> B[Service Worker 激活并控制页面]
  B --> W[ResourceTiming 中已观察的最多32个合格URL]
  W --> V[验证消息来源和URL策略后逐个读取并保留]
  B --> C{后续请求符合静态资源规则?}
  C -->|否| D[浏览器正常处理]
  C -->|是| E{当前发布缓存命中?}
  E -->|是| F[返回缓存资源]
  E -->|否| G[请求网络]
  G --> H[返回响应并仅保留符合规则的响应]
```

新增普通页面、组件或业务模块，无需调用缓存 API，也无需单独注册 Service Worker。继续使用现有构建和根布局即可。一个站点的根作用域由这里统一管理；业务模块不要另行注册相同作用域的 worker 来覆盖它。

## 缓存何时生效

请求必须是同源 GET、无查询参数，文件位于 `/_next/static/` 或 `/assets/` 下，文件名包含受支持的构建版本标识，扩展名为 JS、CSS 或字体。响应必须成功、没有重定向、MIME 正确且明确声明 `Cache-Control: immutable`；`private`、`no-store`、`no-cache`、`Set-Cookie` 和 `Vary: *` 会阻止保留。显式 reload、no-cache、no-store 请求也会绕过此缓存。精确规则以 `policy.ts` 为准。

自定义静态资源要复用此能力，需要满足相同规则。普通图片、上传附件、第三方 CDN 资源和带查询参数的资源目前不在范围内；资源内容变化必须更换版本 URL，不能在原版本 URL 下替换内容。

它采用运行时缓存，没有全量构建或路由预缓存清单。注册发生在页面加载之后；ready 且 worker 控制页面时，根组件从原生 ResourceTiming 选择已经观察到的合格 URL，去重后最多发送 32 个。这个上限限制首访额外读取量，并为后续功能资源保留大部分容量；浏览器 HTTP 缓存通常可直接提供已下载的 immutable 内容，但不能保证补入过程绝无网络流量。计时缓冲区未保留的早期资源、超过上限的资源、尚未访问的功能及已被清理的资源仍走后续运行时缓存。

worker 只接受同源消息，核对实际存在的同源 window client，拒绝过大的列表和错误类型；每个 URL 再次通过共享资源策略。补入按顺序处理，省略凭据、拒绝重定向，并使用正常请求相同的响应许可、串行写入和容量裁剪。查询字符串、片段、URL 凭据、API、HTML、RSC 和第三方 URL 不进入消息或缓存。卸载会取消待注册的 load 监听和 controllerchange 监听；已经发出的原生注册不能撤回，晚到的 ready 结果不再发送补入消息。多条补入消息进行中只执行一条；一次资源失败不阻断其他资源。

## 会话与公开配置的标签页复用

静态资源之外，现有 Zustand store 仅在内存中保存会话和公开配置，不写入 CacheStorage 或其他跨标签存储。

- [SessionHydrator](../../apps/starter/host/src/app/[locale]/_components/runtime/session/session-hydrator.tsx) 的权威 SSR 快照会抑制重复 initial bootstrap。[useFetchSession](../../packages/saas-client/src/hooks/use-fetch-session.ts) 合并同时进行的 initial、focus 和 visibility 读取，读取结束后的再次聚焦仍立即检查撤销，不设置认证 TTL。manual/mutation 显式读取取消旧工作并重新请求。
- [session store](../../packages/saas-client/src/runtime/state/session.ts) 在 hydration、清理/退出、会话替换和团队选择时推进 revision，并取消旧读取。即使传输忽略取消，晚到成功和失败也不能改写新状态。被动读取失败保留已有会话与时间戳；有效匿名响应清除会话；SSR 身份边界变化最多触发一次路由 refresh。组件重挂载不拥有这个标签页请求的生命周期。
- [public-config store](../../packages/saas-client/src/runtime/state/public-config.ts) 用 `PUBLIC_CONFIG_FRESHNESS_MS = 60_000` 限制公开 UI 配置的新鲜期：附近导航复用当前快照，过期后的导航、focus 或 visibility 事件发起一次共享读取，不后台轮询。切换页面不取消共享请求；失败保留旧值且不延长新鲜期，下次事件可重试。显式替换配置快照会取消旧读取并忽略晚到结果。
- 两类 HTTP 读取继续使用 `cache: "no-store"`。浏览器快照只影响展示；服务端操作仍读取真实会话、权限和运行配置。公开 HTML 来自边缘缓存时，也不能把 HTML 或本地快照当成服务端许可依据。

## 断网时实际能做什么

| 场景 | 当前支持程度 |
| --- | --- |
| 读取已保留的静态 chunk | 支持，前提是 worker 已控制页面且缓存仍存在 |
| 已打开页面的纯本地交互 | 取决于功能本身；不依赖网络的交互可继续工作 |
| 断网后刷新页面、直接打开某个页面或进入未访问功能 | 没有离线可用保证；没有缓存 HTML 或导航回退应用壳 |
| 离线读取业务数据、登录或执行服务端操作 | 未提供；不缓存 API、RSC 或认证数据 |
| 离线保存并在恢复联网后提交 | 未提供本地业务存储、待提交队列或冲突处理 |
| 安装到桌面或手机主屏幕 | 此模块未配置安装能力；Service Worker 本身不等于完整 PWA |

词包按模块加载减少的是服务端资源求值和客户端 provider 的序列化内容。随 HTML/RSC 传递的词包不会因为这个资源缓存而获得离线保证，详见 [i18n 指南](../i18n/routing.md)。

## 更新、容量与性能边界

缓存按构建发布标识隔离，最多保留 160 个条目，超过后按缓存键的顺序删除较早写入的条目。这是条目数上限，不是字节配额，也不是按最近访问时间淘汰的 LRU。浏览器仍可能因存储压力或用户操作删除缓存，不能将它当作业务数据的持久存储。

注册使用 `updateViaCache: "none"`。新 worker 遵循浏览器等待生命周期，不调用 `skipWaiting` 强制接管旧页面；通常需要关闭旧 worker 控制的页面后才激活。激活时只清理自身前缀下的旧发布缓存，保留其他模块的缓存。长期不关闭的页面可能延后更新；当前没有“发现新版本，点击更新”的产品提示。

CacheStorage 读写失败时尽量退回正常网络请求；网络也不可用时，不承诺资源可读。普通浏览器 HTTP 缓存本来就能复用 immutable 资源，因此此模块的增量价值主要是显式的缓存管理和可验证的离线资源命中。尚未提供加载速度、流量节约或相对 HTTP 缓存的收益基准，不能据此承诺首屏加速。

## 正式应用需要离线能力时

应按具体业务设计以下能力，再扩展统一的 worker，而不是放宽当前规则缓存全部响应：

1. **应用入口**：定义可离线运行的客户端应用壳、必要资源的预缓存，以及断网时允许访问的导航范围。当前依赖 RSC/服务端读取的页面不会自动变成本地应用。
2. **本地数据**：选择需要离线读取或编辑的数据，使用 IndexedDB 等本地存储，明确过期策略、容量及版本迁移；按用户和租户隔离，定义退出登录、切换租户后的保留或删除规则。
3. **同步协议**：定义待提交操作、联网后重试、服务端幂等、冲突处理和失败反馈；仅添加后台同步事件不足以保证业务正确性或各浏览器都能后台执行。
4. **用户体验**：提供离线、数据陈旧、待同步和新版本提示，定义哪些操作必须联网。产品需要安装时再增加 manifest、图标和安装体验。

这些能力尚未实现。普通在线 SaaS 可以直接复用当前静态缓存；离线编辑器、笔记或其他本地优先产品，需要在此基础上落实自己的数据与同步设计。

## 验证入口

- [缓存规则单测](../../packages/saas-client/src/runtime/assets/policy.test.ts)：可缓存请求、响应和明确排除的情况。
- [worker 消息单测](../../packages/saas-client/src/runtime/assets/worker.test.ts)与[根组件生命周期单测](../../apps/starter/host/src/app/[locale]/_components/runtime/browser-asset-cache.test.ts)：来源与列表校验、凭据隔离、复用/失败、ready/control 和卸载后晚到结果。
- [会话读取单测](../../packages/saas-client/src/hooks/use-fetch-session.test.ts)与[公开配置单测](../../packages/saas-client/src/runtime/state/public-config.test.ts)：水合抑制、共享读取、撤销、显式刷新、身份/团队变化后的取消与晚到结果，以及配置过期和重试。
- [真实构建资源浏览器测试](../../apps/starter/tests/e2e/browser-asset-cache.test.ts)：首次访问无需显式重复 fetch 即有实际 chunk 进入 CacheStorage，断网后响应确实来自 Service Worker，并排除 HTML/API。
- [生命周期浏览器测试](../../apps/starter/tests/e2e/browser-asset-cache-lifecycle.test.ts)：验证旧页面等待、新版本激活、自有缓存清理、保留其他缓存及容量上限。

真实浏览器验证需使用生产构建或既有 E2E 流程；开发模式不注册此 worker。检查首访时先等待页面受到 worker 控制，在显式重复请求之前确认已观察的目标静态资源进入 CacheStorage，再断网复取。单个 chunk 的离线读取通过不代表整个应用的离线用户流程通过。改动运行代码后，按根目录 [AGENTS.md](../../AGENTS.md) 运行相应检查。
