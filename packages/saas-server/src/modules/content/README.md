# 内容读取与发布事实

将文件构建产物和注入的 CMS 读取能力投影为统一摘要、正文、语言组与有界页面事实。[应用装配](../../composition/content/index.ts) 选择配置、实时管理员 guard、时钟和来源；构造服务不执行来源 I/O。

| 入口 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts)、[ports.ts](ports.ts)、[file-types.ts](file-types.ts) | 来源中立的内容模型、注入能力和文件构建产物 |
| [service.ts](service.ts)、[directory.ts](directory.ts) | 原生集合/路径读取，以及共享预算内的发布事实汇总 |
| [configuration.ts](configuration.ts) | 来源选择、挂载分区和配置冲突判断 |
| [sources](sources/README.md) | CMS、文件和代码路由各自的投影；通过端口选择实现 |
| [blog](blog/README.md)、[docs](docs/README.md) | 各自的读取、导航、搜索和重定向语义 |
| [schemas](schemas/README.md)、[topology](topology/README.md)、[mdx](mdx/README.md) | 构建校验、来源拓扑与有限正文/文本加载 |
| [representations](representations/README.md)、[discovery](discovery/README.md) | Markdown 表达、缓存清理和发现输出 |
| [rendering](rendering/README.md)、[policy](policy/README.md) | 正文呈现接入及 Markdown 指令词汇 |
| `blog-*` 叶子、[blog-routing.ts](blog-routing.ts)、[llms.ts](llms.ts) | 列表路径/分页/可见性和完整目录的 llms 投影；分页导航适配仍有框架依赖 |
| [tests](tests/README.md) | 注入、来源选择、授权顺序与作用域隔离回归 |

最小消费者从 `service.ts` 构造原生服务，类型从 `contracts.ts`、`ports.ts` 和 `file-types.ts` 导入。`index.ts` 同时导出可选 CMS/代码实现；类型经过该 barrel 也会让编译器跟随实现依赖。页面与 SEO 类型使用 [SEO contracts](../seo/pages/contracts.ts) 叶子，不能为读取类型加载默认服务。

`listCollection` 保留禁用、可用但为空和来源失败的区别；`readByPath` 先选择分区，文件正文不会枚举其他 CMS 分区。`readCollectionBasis` 为导航、语言组、正文与 fallback 共用一份服务端 basis。每次管理员读取都先检查实时授权，原始 CMS basis 不跨客户端边界。

`ContentDependencies.pageFacts` 显式选择代码页与博客派生事实贡献者，省略时标为 disabled/unselected。默认应用装配注入原有实现；只选择文件读取的应用不必加载 OpenAPI、CMS 或博客文案。所有选中事实仍共享原生候选数、字节和截止时间预算，失败保持可见。

请求内读取复用既有 React cache；CMS 提交后的可见性读取使用 `createApplicationFreshContentService`。元数据、sitemap 和 llms 消费同一份页面事实，不能把不完整目录标为完整。真实 D1 行为见 [内容来源集成测试](../../../../../tests/integration/content-source.test.ts)。
