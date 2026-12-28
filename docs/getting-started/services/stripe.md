# Stripe：测试计费准备

> [文档地图](../../README.md) → [接入教程](README.md)

选择现在验证收费时再接入。当前统一 setup 只准备 **test** 资源；资源、凭据与 webhook 必须来自同一账户及测试环境/沙箱。

## 1. 选择环境并准备应用密钥

在 [Stripe Dashboard](https://dashboard.stripe.com/)确认目标账户和测试环境，进入对应 API keys 页面。将以下值私下提供给忽略的 `.env`，不贴到聊天中：

| 值 | 用途 | 用户 / setup 分工 |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | 服务器管理客户、订阅和支付 | 用户提供 `sk_test_…` 或权限足够的 `rk_test_…`；setup 不生成长期密钥 |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | 浏览器支付组件 | 用户提供同一环境的 `pk_test_…`；这是明确公开的构建值 |
| `STRIPE_WEBHOOK_SECRET` | 验证本站 webhook 事件 | setup 创建目标 endpoint 时可返回；复用已有 endpoint 时可能需要用户提供已有签名密钥 |
| `STRIPE_PRICE_*`、门户 ID | 代码目录对应的产品价格与门户 | setup 按当前目录创建或复用，不需要一开始手工填满所有价格 |

## 2. 选择准备方式

向导中选择“准备 Stripe 测试计费”；CLI 使用 `pnpm run setup --stripe`。如果已经通过 Stripe CLI 登录，setup 也支持用其准备资源；CLI 授权不能替代已部署应用需要的长期 server/browser keys。

无需为了走通本地或云端基础配置而先准备 Stripe。向导不勾选会传 `--no-stripe`，它跳过资源准备，保留现有计费配置，并不关闭已有购买或结算。

## 3. 检查、应用与实际验证

先核对账户、模式和目录，再执行审阅过的计划。setup 准备测试目录、customer portal 和 webhook，具体支持与复用语义见 [setup](../../setup.md)。应用配置后还需要 GitHub Actions 构建发布，尤其是 browser key 的变更。

在部署站点实际完成一次测试支付，核对 webhook 被接收、工作区权益和账单状态正确。不能仅凭 `confirmPayment` 前端结果确认订阅已生效。计费模型见 [计费入口](../../billing/README.md)。

本地需要真实 webhook 时，用自己的 Stripe CLI 运行 `stripe listen --forward-to localhost:3000/api/stripe/webhook`，把该监听会话返回的签名密钥私下用于本地环境。它与生产 endpoint 的 secret 不互换。

正式收款需要独立准备并验证 live 账户、目录映射、密钥和 webhook。不要把 test ID 直接改成 live 模式；已有购买和版本定义必须遵循 [目录扩展规则](../../../packages/saas-server/src/modules/billing/catalog/README.md)。
