# 应用直接发布的静态资源

由所选应用宿主的 publicDir 进入 Vite/Worker 静态发布管线，发布到站点根路径，供品牌引用、邮件及 Swagger iframe 使用。资源属于应用身份输入。

| 路径 | 职责 |
| --- | --- |
| [logo.svg](<logo.svg>) | 品牌生成器的 SVG 输出 |
| [logo.png](<logo.png>) | 邮件等需要位图的品牌输出 |
| [swagger-ui/](<swagger-ui/README.md>) | 隔离的公共 API 交互参考及本地资源 |
| [.assetsignore](<.assetsignore>) | 静态上传排除 source map 和目录 README |
| [.gitkeep](<.gitkeep>) | 保留资源根目录 |

品牌定义见[logo 常量](<../config/constants/logo.ts>)，输出由[品牌生成器](<../../../tools/logo-assets.ts>)维护；发布接入见[宿主 Vite 配置](<../host/vite.config.ts>)。隔离规则见[API 浏览器设计](<../../../docs/api/reference-ui.md>)。
