# 个人通知生产入口

保留通知 URL 的会话准入和浏览器挂载。个人收件箱、过滤、消息和 HTTP 读取由产品应用拥有，原生页面不再读取业务记录。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 匿名用户进入登录并保留通知返回路径 |
| [[[...path]]/](<[[...path]]/README.md>) | 根路径及后代链接进入同一个产品应用 |

应用路由见[产品入口](<../../../../../../client/src/routes.tsx>)；挂载实现见[ProductWorkspacePage](<../../_components/runtime/product-workspace-page.tsx>)。
