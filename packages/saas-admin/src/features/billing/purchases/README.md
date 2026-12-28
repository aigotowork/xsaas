# 购买记录路由

支持管理员按客户、固定商品版本和供应商身份查询购买记录，再进入购买明细。

管理 commerce 服务负责查询；共享 `CommerceCollection` 显示有界结果、来源覆盖和错误状态。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 授权并解析购买查询，加载服务端分页结果。 |
| [[purchaseId]/](<[purchaseId]/README.md>) | 购买条款、付款、履约与 Checkout 关联恢复。 |

界面结构见 [商业记录组件](<../_components/commerce/README.md>)；读取入口见 [管理商业服务](<../../../../../saas-server/src/modules/administration/billing/console/commerce.ts>)。
