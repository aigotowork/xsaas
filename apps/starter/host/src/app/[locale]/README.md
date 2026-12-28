# 本地化路由入口

承载站点所有本地化页面的根布局、共享界面和路由分组。`layout.tsx` 校验 URL locale 并交给 `RootShell` 输出文档外壳。

由 App Router / Vinext 发现路由；公开内容、登录页和登录后的应用在同一根壳下运行，各分组拥有自己的消息与访问边界。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](layout.tsx) | 唯一根 layout、locale 参数与站点默认 metadata |
| [not-found.tsx](not-found.tsx) | 共享本地化 404 恢复界面 |
| [opengraph-image.tsx](opengraph-image.tsx) | 子路由未覆盖时使用的默认社交图片入口 |
| [_components/](_components/README.md) | locale 页面共享的界面与浏览器运行支持 |
| [_layouts/](_layouts/README.md) | 公共站点导航、正文与页脚的布局槽位 |
| [(marketing)/](%28marketing%29/README.md) | 公开营销、内容与文档页面 |
| [(auth)/](%28auth%29/README.md) | 登录、注册和账户恢复页面 |
| [(legal)/](%28legal%29/README.md) | 条款与隐私页面 |
| [(app)/](%28app%29/README.md) | 工作区、设置、管理与授权页面 |
| [[...notFound]/](%5B...notFound%5D/README.md) | 将未匹配 URL 交给框架 404 |
| [r/](r/README.md) | 推荐链接捕获与跳转入口 |

继续阅读：[路由与渲染选择](../../../../../../docs/runtime/rendering-and-navigation.md)；[国际化路由](../../../../../../docs/i18n/routing.md)。
