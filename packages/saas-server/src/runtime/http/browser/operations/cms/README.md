# CMS 浏览器操作

把 CMS 私有契约接到编辑、读取、媒体和发布能力，供后台 cookie HTTP 与生成 Actions 使用。

[browser 域根](../../../../../contracts/browser/index.ts)注入 CMS 与图片能力；本层将变更结果和缓存清理反馈交给界面。

| 路径 | 职责 |
| --- | --- |
| [index.ts](<index.ts>) | 声明上下文并合并 CMS router |
| [entries.ts](<entries.ts>) | 条目创建、编辑、删除、翻译与发布 |
| [workspace.ts](<workspace.ts>) | 列表和编辑器工作区读取 |
| [navigation.ts](<navigation.ts>) | 导航树及图标操作 |
| [tags.ts](<tags.ts>) | 标签管理及领域缓存清理 |
| [media.ts](<media.ts>)、[picker.ts](<picker.ts>)、[upload.ts](<upload.ts>) | 媒体库变更、选择器读取和图片上传 |
| [versions.ts](<versions.ts>) | 版本历史读取与恢复 |

输入和返回投影见[原生契约](../../../../../contracts/browser/cms.ts)；工作区边界见[客户端工作区设计](../../../../../../../../docs/admin-console/client-workspace.md)。
