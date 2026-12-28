# 组件索引与迁移工具

入口：[基础组件](../../../packages/ui/src/components/AGENTS.md)、[编辑器基础层](../../../packages/ui/src/editor/AGENTS.md)、[CMS 业务适配](../../../packages/saas-admin/src/features/cms/_components/editor/AGENTS.md)。按用途分类，通过具体模块导入；不添加全量 runtime barrel。

`catalog.mjs` 读取原生导出、使用注释和目录元信息，`generate.mjs` 生成对应的 `AGENTS.md`。工具实现与维护约定放在本目录；历史任务与验证见[原迁移记录](../../../.controller/design-system-components/README.md)。

生成器使用显式所选应用的 TypeScript 上下文；根配置仅保留 workspace references。声明诊断按批汇总，全部有效才写入指南。UI 允许消费所选应用生成的无消息载荷描述符，配置、消息加载器、Actions、业务服务和主机实现仍不属于 foundation。

## 单一信息来源

| 信息 | 手工维护处 | 生成结果 |
| --- | --- | --- |
| 目录职责与使用条件 | 目录 .xmeta.yaml：schema: package、description、可选 content | 当前目录说明与直接子目录路由 |
| export 使用语义 | 实际声明旁 JSDoc @aiusage（兼容现存 @aiUsage） | 对应 export 的简短用法 |
| 参数、类型、导出/重导出 | TypeScript 原生声明和编译器 | 公开名称、导入路径、简写签名、源码链接 |

父层不复制下层清单。类型、默认值、完整继承以源码为准，索引明确是简写。类型 export 可不写 usage；运行时公开 export 必须有非空 @aiusage。工具不执行组件、不从函数体推断用途。注释说明用途或组合条件，不用“Render Foo”凑门槛。

## 命令与恢复

| 命令 | 行为 |
| --- | --- |
| `pnpm run design-system:guides` | 验证所有元信息和公开声明后生成索引 |
| `pnpm run design-system:guides:check` | 只读检查；缺少元信息、运行时 export 用法、无法解析的 export 或过期索引返回非零；接入 lint |
| `pnpm run test:unit tools/design-system/components/catalog.test.mjs` | 工具契约回归 |
| `pnpm run design-system:migrate` | 预览既定组件和编辑器迁移映射 |
| `pnpm run design-system:migrate:check` | 检查已知旧路径是否仍需迁移 |
| `pnpm run design-system:migrate --apply` | 冲突检查后搬迁、同步引用与样式债务 key；重复运行不再改动 |

`migrate.mjs` 和 `migration-map.mjs` 保存明确的组件和编辑器迁移映射，不是通用 JavaScript 重构器。它替换带边界的已知路径，以及能解析到实际文件的相对字符串路径，不声称理解动态路径表达式。执行记录、归档验证文件、构建 HTML 和工具自身不改写。保留 use client、导出方式、样式按需入口与原有样式债务，不扩大豁免。第一笔写入前复核输入，目标存在则拒绝覆盖；跨文件操作不是事务，中途 I/O 失败应按报错恢复。

新 registry 根层路径只有在存在真实落点文件时才参与引用重写，避免迁移规则测试中的合成文件名。

## 维护

先选用途类别；没有业务服务、鉴权或产品数据请求才进入 foundation。共享交互状态属于组件，业务流程状态属于业务 owner。最近的目录元信息交代实际上下文，例如现有编辑控件需要 Ant Design 与 locale provider；“无业务逻辑”不等于“无依赖”。

新增目录维护一段职责；runtime export 的实际声明旁补 @aiusage；运行生成和检查。fixture/preview/stories 共用权威实现。不要为静态组件机械添加无意义的 fixture 或空 play。基础系统总览由同一 Storybook/工作台消费。

shadcn 的 aliases.ui 只有一个输出目录，不表达用途分类。components.json 指向新的 components 根；CLI 可能不识别嵌套的已安装文件。现有组件应对真实分类路径做 diff，不直接 --overwrite。新增后先归类并同步引用，再生成索引；已知组件的根层落点由迁移映射归类。新组件显式补分类映射，不能留下两份实现。没有改写上游 shadcn。

门控证明声明/索引一致及选定的直接依赖边界，不证明说明质量、完整场景、可访问性或视觉正确。正常测试通过不要求 AI 读图；设计判断、调试或无法解释的差异才检查像素。实际验证和限制见上方原迁移记录。
