# CMS 集合业务界面

为集合工作区提供分页条目列表、内容编辑与发布、翻译上下文和版本管理。

`_workspace` 的 screen 装配这些组件；读写通过生成的 CMS Actions，内容表单使用 RHF 和共享 schema，富文本延迟加载。

| 路径 | 职责 |
| --- | --- |
| [cms-entries-table.tsx](<cms-entries-table.tsx>) | URL 筛选、实际分页、翻译覆盖与安全删除。 |
| [cms-entry-form.tsx](<cms-entry-form.tsx>)、[cms-entry-form.css](<cms-entry-form.css>)、[cms-entry-form.test.tsx](<cms-entry-form.test.tsx>) | 条目编辑、保存/发布、标签、SEO 与组合回归。 |
| [cms-dynamic-field.tsx](<cms-dynamic-field.tsx>) | 将配置字段映射到受 RHF 管理的控件。 |
| [cms-entry-locale-switcher.tsx](<cms-entry-locale-switcher.tsx>) | 保留列表返回范围的语言切换和翻译创建。 |
| [cms-translation-stale-banner.tsx](<cms-translation-stale-banner.tsx>) | 翻译过时提示、重新翻译与标记已审阅。 |
| [featured-image-upload.tsx](<featured-image-upload.tsx>) | 特色图上传及媒体库选择。 |
| [version-history.tsx](<version-history.tsx>) | 读取、比较、恢复和删除条目版本。 |
| [version-history-markdown.ts](<version-history-markdown.ts>) | 将持久化 TipTap JSON 投影为版本比较文本；不加载 UI 或服务。 |
| [entry-delete-description.test.ts](<entry-delete-description.test.ts>) | 删除提示与语言范围说明的回归。 |
| [layouts/](<layouts/README.md>) | 编辑器与版本历史的局部区域布局。 |
| [navigation/](<navigation/README.md>) | 校验集合内返回位置并保留筛选。 |

导航和 loader 见 [集合工作区](<../_workspace/README.md>)；输入声明见 [条目 schema](<../../../../../../saas-server/src/modules/cms/schemas/entry.schema.ts>)。

[cms-entry-metadata.tsx](<cms-entry-metadata.tsx>) 拥有折叠的 slug、SEO 与自定义字段，仍消费父表单的 RHF 状态。场景按 [条目编辑](<cms-entry.stories.tsx>)、[列表读取与重试](<cms-entry-inventory.stories.tsx>)、[特色图与版本](<cms-media-version.stories.tsx>) 组织；它们保留原有 Data Router 和提交合同，仅在外部 Action 边界使用有限替身。

表单帮助文字中的标签和导航链接复用 `cms-entry-form.css` 的 `cms-entry-form-help-link` 语义类，普通、悬停、聚焦和激活状态均保留下划线；链接语义不只依赖主题颜色。版本差异继续使用 Ant Design 的 `colorSuccessText` / `colorErrorText` 与对应 `Bg` / `BgHover`，可读性策略由共享管理端 provider 统一拥有。

懒加载富文本仍使用 `dynamic({ ssr: false })` 保留客户端包边界；等待分支仅显示八行装饰骨架，关闭默认 title，避免向辅助技术暴露空的 h3 标题。加载就绪与表单交互仍由真实编辑器负责。

创建校验场景在原生 Vitest 浏览器中按真实 textbox 的角色和目录名称定位，使用 `expect.element` 默认就绪重试后确认编辑区属于当前 canvas，避免将动态 canvas 文字固化为父级选择器；普通 Storybook 保留 DOM finder。不会预加载、提高超时或替换懒加载编辑器；保存后的标题聚焦和禁止无效 Action 断言保持不变。媒体空集合场景分别等待文本挂载和原生弹窗可见。
