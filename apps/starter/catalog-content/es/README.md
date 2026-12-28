# 西班牙语商业目录说明

提供 `locale=es` 的商业目录解释。后台目录读取这些文案作搜索与详情展示；公开定价读取商品说明及权益、钱包摘要。

由 [Vite 装载入口](../../../../packages/saas-server/src/modules/billing/catalog-content/bundled.ts)打包；[注册表](../../../../packages/saas-server/src/modules/billing/catalog-content/registry.ts)按语言、分类、ID 和修订精确查找，缺失时返回 null。

| 路径 | 职责 |
| --- | --- |
| [entitlements/](entitlements/README.md) | 功能门槛、工作区容量和周期额度的用途与接入边界 |
| [meters/](meters/README.md) | 参考 meter 的功能门槛和扣减方式 |
| [packages/](packages/README.md) | 基础容量、叠加席位及积分授予组合的用途 |
| [products/](products/README.md) | 订阅、附加席位与一次性积分商品的用途 |
| [wallets/](wallets/README.md) | 积分单位与余额批次消费语义 |

修改文案先读[说明维护边界](../README.md)与[内容 schema](../../../../packages/saas-server/src/modules/billing/schemas/catalog-content.schema.ts)；核对使用位置读[后台目录查询](../../../../packages/saas-server/src/modules/administration/billing/console/catalog.ts)或[公开定价投影](../../../../packages/saas-server/src/modules/public-site/pricing.ts)。
