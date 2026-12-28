# 管理契约实现

把管理操作契约绑定到注入的服务，映射为管理 HTTP 和生成消费者共用的原生 router。

[admin 域根](../../../../contracts/admin/index.ts)关联此处实现；[管理装配](../index.ts)消费所选应用的 `generated/http/admin-routes.ts`，在管理准入后提供能力。

| 路径 | 职责 |
| --- | --- |
| [users.ts](<users.ts>)、[blocked-emails.ts](<blocked-emails.ts>)、[oauth-apps.ts](<oauth-apps.ts>) | 用户、封禁、邮箱规则和 OAuth 应用管理 |
| [cms.ts](<cms.ts>) | CMS 条目管理及缓存清理结果 |
| [teams.ts](<teams.ts>) | 团队订阅管理 |
| [system.ts](<system.ts>) | CMS 和平台维护命令 |
| [promotion.ts](<promotion.ts>) | 活动、奖励、资源及兑换码管理 |
| [feedback.ts](<feedback.ts>)、[mail.ts](<mail.ts>)、[notifications.ts](<notifications.ts>) | 反馈处理、平台邮件和通知发布 |
| [cms.test.ts](<cms.test.ts>) | 同目录 *.test.ts 验证 CMS、反馈、邮件、通知和 OAuth 适配 |

领域边界从[管理服务](../../../../modules/administration/README.md)进入；新增接口先改[管理契约](../../../../contracts/admin/README.md)。
