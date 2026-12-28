# 营销运营工作区

按活动、兑换代码、Stripe 折扣资源和奖励恢复组织营销管理任务。

[screen.tsx](<screen.tsx>) 获取管理员身份，经 [营销管理装配](<../../../../saas-server/src/composition/promotion/administration.ts>) 读取首批活动；浏览器组件消费 admin-promotions Actions，服务层拥有规则、预览与实际写入。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权、初始活动页与 staff 身份传递 |
| [layout.tsx](<../../app.tsx>) | 营销工作区客户端消息范围 |
| [_components/](<_components/README.md>) | 活动、代码、资源与奖励管理组件 |
| [_tests/](<_tests/README.md>) | 营销表单和工作区的呈现回归 |

规则和运营边界见 [营销领域入口](<../../../../../docs/promotion/README.md>)；原生管理输入见 [promotion-admin schema](<../../../../saas-server/src/modules/promotion/schemas/promotion-admin.ts>)。
