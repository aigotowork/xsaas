# 商品目录发布校验

所选应用的 `billing:catalog:check` 与 CI 通过[原生命令入口](../commands/billing-bindings-check.ts)调用这里，比较当前目录和已发布基线，验证商品定义、版本及 Stripe 映射兼容性。

应用 manifest 的 `xsaas.billingCatalog` 是显式源码前置声明：`true` 执行完整校验，`false` 在任何 catalog、bindings 或历史 Git 读取前返回；未声明、非布尔值和非法基线参数均拒绝。选择规则由[应用上下文](../application/README.md)与原生命令拥有，不从凭据、checkout 开关或目录是否存在推断。

选入后，入口调用本目录的 `validateBillingCatalog`，再校验映射。目录只读取、验证一次，不在入口前重复运行同一目录校验。本目录的低层显式校验器始终校验传入的所选目录；不把缺失输入或历史不兼容转成“未选入”。

| 文件 | 职责 |
| --- | --- |
| [check.ts](check.ts) | 读取 manifest/定义文件，加载 Git 或显式基线，再调用目录校验规则 |

数据来自所选应用的 `catalog/` 与 `catalog-bindings/`；[Starter catalog](../../../../apps/starter/catalog/README.md)是完整参考。规则由 Billing 的目录模块拥有；脚本只负责输入与结果编排。版本与映射的维护方式见[计费目录说明](../../../../docs/billing/README.md)。
