# 计费复核记录

为已有计费对象保存可审计的 staff 复核说明，并提供对象定位与历史查询。

[管理工作台](../../../administration/billing/console/workbench.ts) 在实时管理员授权后调用，传入原始运行时和操作者；复核记录不替代支付或履约事实。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 复核对象、命令、记录和结果长度边界 |
| [service.ts](service.ts) | 验证对象、写入复核收据并查询记录 |

待复核对象筛选见 [exceptions](../exceptions/README.md)，scope 与游标约束见 [queries](../README.md)。
