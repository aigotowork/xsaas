# CMS 共享业务组件

为集合、导航、标签和媒体页面提供状态、翻译语言展示、写后反馈和富文本能力。

`CmsWriteFeedback` 由 CMS layout 挂载；具体页面调用反馈 hook。翻译组件接收拥有者提供的事件，富文本由集合表单延迟加载。

| 路径 | 职责 |
| --- | --- |
| [cms-entry-status-badge.tsx](<cms-entry-status-badge.tsx>) | 按共享状态配置显示发布状态与标签。 |
| [cms-translation-switcher.tsx](<cms-translation-switcher.tsx>) | 展示语言兄弟及创建翻译控件。 |
| [locale-coverage-badges.tsx](<locale-coverage-badges.tsx>)、[locale-coverage-badges.test.ts](<locale-coverage-badges.test.ts>) | 启用语言的覆盖与当前语言标记。 |
| [zone-purge-warning.tsx](<zone-purge-warning.tsx>)、[zone-purge-warning.test.ts](<zone-purge-warning.test.ts>) | 跨页面保留已提交写入的缓存及后续效果警告。 |
| [editor/](<editor/README.md>) | CMS 富文本、图片上传与 Markdown 复制适配。 |

持久化和写后效果接口见 [CMS 服务](<../../../../../saas-server/src/modules/cms/README.md>)；集合界面见 [内容集合](<../[collection]/README.md>)。

浏览器场景见 [cms-authoring.stories.tsx](<cms-authoring.stories.tsx>)：发布状态、翻译偏好和写后警告保留/清除。共用 [scenarios/](<scenarios/README.md>) 提供真实 admin provider、隔离 URL 状态及有限记录；不代替真实 Actions、Worker 或持久化验收。
