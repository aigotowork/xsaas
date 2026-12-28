# 后台原生能力

组织后台管理专用能力、读取投影和工具；账户通用管理仍由 account，领域业务规则仍由各所属服务拥有。

后台页面、管理 API 与私有 Actions 通过 application 取得这些能力；本目录中的工厂要求显式依赖。

| 路径 | 职责 |
| --- | --- |
| [admin-principal/README.md](<admin-principal/README.md>) | 实时平台管理员身份和内部授权 |
| [admin-oauth-grants/README.md](<admin-oauth-grants/README.md>) | 管理员自己的内部 OAuth 授权管理 |
| [billing/README.md](<billing/README.md>) | 后台计费资产、目录、维护及检查门面 |
| [team-billing-admin/README.md](<team-billing-admin/README.md>) | 团队订阅的后台变更能力 |
| [teams/README.md](<teams/README.md>) | 团队目录及成员/凭据预览 |
| [promotion/README.md](<promotion/README.md>) | 营销活动、奖励和资源管理 |
| [database-inspector/README.md](<database-inspector/README.md>) | 只读场景、执行观测和关系图 |
| [database-studio/README.md](<database-studio/README.md>) | Studio 原生查询准入和执行 |
| [system-actions/README.md](<system-actions/README.md>) | 缓存清理、CMS 索引与系统维护 |
| [seo/README.md](<seo/README.md>) | SEO 后台公共页面定位投影 |
| [admin-oauth-grants.test.ts](<admin-oauth-grants.test.ts>)、[system-actions.test.ts](<system-actions.test.ts>) | 授权管理和系统维护的边界验证 |

具体依赖从[后台装配](../../composition/admin/README.md)或所属 application 域进入；管理接口见[admin 契约](../../contracts/admin/README.md)。
