# CMS 管理

CMS 内容集合、媒体、导航树和标签都由共享 Admin SPA 承载。应用选择 `cmsAdminFeature`，能力投影决定是否贡献路由和导航；所有 HTTP 操作独立检查真实管理员和 CMS 能力。

| 模块 | 职责 |
| --- | --- |
| [screen.tsx](screen.tsx) | 按配置列出集合、导航和管理工具 |
| [功能贡献](../../composition/features.ts) | CMS 能力投影、完整页面路径和配置集合路由 |
| [[collection]/_workspace](<[collection]/_workspace/README.md>) | 列表、新建、编辑、加载、history、查询和离开保护 |
| [_components](<_components/README.md>) | 状态、翻译、写入警告和 CMS 编辑器适配 |
| [media](media/README.md) | 媒体分页、详情和 alt 编辑 |
| [navigation](navigation/README.md) | 按配置站点键管理导航树 |
| [tags](tags/README.md) | 标签列表、编辑和语言关联 |
| [layout.test.ts](layout.test.ts) | 旧框架 layout 移除后的能力选择回归 |

`CmsWriteFeedback` 由外层 AdminApp 持有，保留跨页面的写入后续效果警告。`SimpleEditor` 为共享 UI 控件注入编辑器消息。读写都消费生成的浏览器 HTTP 绑定，表单反馈保留原有回调与字段校验。完整状态约束见 [工作区设计](../../../../../docs/admin-console/client-workspace.md)。
