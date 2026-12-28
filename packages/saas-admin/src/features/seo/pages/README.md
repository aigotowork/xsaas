# SEO 页面目录

按共享查询展示候选页面目录、路径分组、分页及检查选择。

[screen.tsx](<screen.tsx>) 先解析 admin SEO query，再调用 readAdminSeoDirectory；[SeoDirectory](<../_components/seo-directory.tsx>) 使用事实 DTO 呈现目录并导航到候选详情。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权、查询错误处理与有界目录读取 |
| [detail/](<detail/README.md>) | 按候选引用定位页面详情 |

筛选输入见 [SEO 查询 schema](<../../../../../saas-server/src/modules/seo/schemas/admin-seo-query.schema.ts>)；目录 basis 与候选语义见 [页面事实](<../../../../../saas-server/src/modules/seo/pages/README.md>)。
