# 工作区订阅与支付交互

为 `WorkspaceBilling` 提供套餐、扩展项、Stripe 支付确认与门户按钮，服务个人和团队工作区。

服务端计费视图传入团队、订阅、权限与试用资格；客户端调用生成 billing Actions，复用订阅生命周期及支付回跳规则。

| 路径 | 职责 |
| --- | --- |
| [plan-cards.tsx](plan-cards.tsx) | 套餐选择、Checkout 请求身份、试用回跳与激活轮询 |
| [plan-card-actions.tsx](plan-card-actions.tsx) | 原生策略选出的操作、取消确认和付款恢复提示；不执行 Action 或判定资格 |
| [addon-cards.tsx](addon-cards.tsx) | 按工作区与订阅状态更新扩展项数量 |
| [customer-portal-button.tsx](customer-portal-button.tsx) | 创建并打开 Stripe 客户门户会话 |
| [stripe-payment-form.tsx](stripe-payment-form.tsx) | 使用 Stripe Elements 确认付款或 SetupIntent |
| [use-payment-return.ts](use-payment-return.ts) | 消费支付回跳查询状态并协调一次恢复处理 |
| `*.stories.tsx` | 真实套餐/扩展项、权限与停购、取消/欠费弹层、Checkout 拒绝重试、试用待确认、门户等待/拒绝及支付提供者未就绪场景 |
| [billing.fixture.ts](billing.fixture.ts)、[billing-actions.preview.ts](billing-actions.preview.ts) | 固定工作区、原生消息/配置和生成 Action 的类型化预览替身；每个场景清理配置、草稿与调用记录 |

Storybook 复用公共 Intl/主题和真实 `next-safe-action`，套餐场景局部使用 `NuqsTestingAdapter`。商品名称、金额、限额来自配置；空扩展项目录无编辑器，没有付费/试用商品时跳过相应操作场景。保留中的取消弹层参与原生 a11y 检查。Stripe 场景使用真实 `Elements` 的 `stripe=null` 就绪边界，不加载 Stripe 脚本；确认 Intent、微存款验证、门户跳转及 webhook 的到账事实仍需原生集成/浏览器旅程验证，浏览器回跳不代表支付成功。

继续阅读：[共享计费视图](../../../../billing/README.md)；[订阅生命周期](../../../../../../../../saas-server/src/modules/billing/subscriptions/README.md)；[Stripe 接入](../../../../../../../../../docs/billing/setup.md)。
