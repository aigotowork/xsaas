# 公开定价页

在 `/pricing` 展示当前可公开的套餐、附加项和单次商品，并引导进入现有账单流程。

页面调用 createApplicationPublicPricingReader 读取价格投影，按计费开关、购买可用性及空目录状态呈现；购买决策由计费服务提供。

| 路径 | 职责 |
| --- | --- |
| [page.tsx](<page.tsx>) | 读取商品投影、组织周期与禁用/空态 |
| [_components/](<_components/README.md>) | 商品卡、比较、周期切换、FAQ 与分析事件 |

读取装配见[公开定价 reader](<../../../../../../../../packages/saas-server/src/composition/content/public-site.ts>)；商品规则进入[Billing](<../../../../../../../../packages/saas-server/src/modules/billing/README.md>)。
