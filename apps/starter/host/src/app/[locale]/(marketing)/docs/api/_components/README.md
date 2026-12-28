# API 参考展示组件

将公共 API 参考视图渲染为单接口说明、字段表、示例和接口目录。

父页面传入 ApiReferenceView 与翻译标签；DOM 属性约定连接服务器标记和客户端查询过滤，不在此定义公共接口。

| 路径 | 职责 |
| --- | --- |
| [api-operation.tsx](<api-operation.tsx>) | 操作标题、鉴权、参数、请求与响应分区 |
| [api-schema-fields.tsx](<api-schema-fields.tsx>) | 请求/响应字段及参数表 |
| [api-schema-fields.test.ts](<api-schema-fields.test.ts>) | 字段标签、枚举及行渲染约束 |
| [api-code-block.tsx](<api-code-block.tsx>) | 带复制操作的代码容器 |
| [api-json-preview.tsx](<api-json-preview.tsx>) | 结构化 JSON 示例展示 |
| [api-reference-index.tsx](<api-reference-index.tsx>) | 分组方法/路径/摘要列表，链接单接口详情并保留旧锚点 |
| [api-reference-index.test.tsx](api-reference-index.test.tsx) | 真实目录 SSR 经 Markdown 转换后仍保留全部接口链接 |
| [api-reference-filter.tsx](<api-reference-filter.tsx>) | nuqs 查询/方法状态、快捷键与 DOM 过滤 |
| [api-reference-dom.ts](<api-reference-dom.ts>) | 过滤标记、选择器与 HTTP 方法样式约定 |

视图声明见[reference-model](<../../../../../../../../../../packages/saas-server/src/runtime/operation/reference-model.ts>)；参考页边界见[API 页面](<../README.md>)。

[API 参考场景](api-reference.stories.tsx)将小型示例 OpenAPI 文档交给真实 view model 与组件，覆盖参数、必填/可选字段、枚举、请求复制、错误展开，以及目录方法/查询过滤以及单接口详情。nuqs 使用原生内存测试适配器；剪贴板替身在结束后恢复，不执行真实 HTTP 调用。示例满足安装版本的原生 OpenAPI 类型；不宣称该示例覆盖可空响应字段。

字段可选性、响应类型和折叠错误状态使用既有 `muted-foreground` 文本角色，不再叠加导致浅色/深色对比不足的透明度。请求代码块有由现有请求标签与操作摘要组成的区域名称及键盘停靠点，窄屏溢出内容可通过键盘滚动；复制和 Markdown 内容保持原契约。展示结构与可访问性在共享验收窗口中统一复验。
