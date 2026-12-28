# CMS 图标宿主场景

保留共享 CMS 图标的展示场景和规则回归。生产渲染器由 UI 包拥有，公开文档导航与后台 CMS 消费同一实现；清洗和持久化由 CMS 服务端拥有。

| 路径 | 职责 |
| --- | --- |
| [cms-icons.stories.tsx](<cms-icons.stories.tsx>) | 直接渲染规范图标，覆盖节点回退和重复 SVG 的独立渐变 ID |
| [cms-icon.test.ts](<cms-icon.test.ts>) | 核对图标颜色判断与所有 locale 帮助文案的一致性 |

渲染器从[UI content](<../../../../../../../../packages/ui/src/components/content/README.md>)进入；上传清洗从[CMS icons](<../../../../../../../../packages/saas-server/src/modules/cms/icons/README.md>)进入。场景 fixture 表示已清洗文档，不替代上传安全校验。
