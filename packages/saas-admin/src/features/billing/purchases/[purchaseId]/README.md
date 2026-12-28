# 购买详情页面

调查确定购买的固定条款、付款事实和履约效果，并在购买上下文内恢复 Checkout 关联。

从购买列表及相关对象深链进入；服务端先读取购买，再并行读取独立分页的付款/履约及本地恢复信息。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 保留查询与返回范围，组合 PurchaseDetail 和 CheckoutRecoveryBlock，并处理缺失与读取失败。 |

展示分工见 [商业界面](<../../_components/commerce/README.md>)；恢复交互见 [Checkout 关联恢复](<../../_components/commerce/checkout-recovery/README.md>)。
