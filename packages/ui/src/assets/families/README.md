# 语义素材族

按图标用途、身份、编辑语义与装饰意图维护资源绑定和来源信息。

页面与组件消费窄入口；[catalog](../catalog.ts) 引用起始素材，[inventory](../inventory.ts) 为工作台汇集完整向量目录。

| 路径 | 职责 |
| --- | --- |
| [icons/](icons/README.md) | 操作、导航、反馈和对象的通用图标 |
| [editor/](editor/README.md) | 编辑器 SVG 绑定与正文 DOM/CSS 素材 |
| [identity/](identity/README.md) | 组织、登录提供方、客户端与语言标记 |
| [brand.ts](brand.ts) | 产品标记的语义定义和组件导出 |
| [brand-mark.tsx](brand-mark.tsx) | 复用 constants/logo.ts 几何的 SVG 渲染 |
| [decoration.tsx](decoration.tsx) | 标题强调曲线 HeadlineAccent |
| [icons.ts](icons.ts) | 引用通用图标定义的起始 catalog 槽位 |

增加绑定或选择主题前读 [素材契约](../README.md)；SVG 适配见 [vectors](../vectors/README.md)。
