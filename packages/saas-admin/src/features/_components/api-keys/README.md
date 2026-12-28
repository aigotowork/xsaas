# 客户密钥撤销确认

为客户密钥撤销提供原因输入、确认及操作结果反馈。

[详情凭据台账](<../admin-api-keys-ledger.tsx>) 与 [客户密钥工作台](<../../api-keys/_components/customer-key-workbench.tsx>) 共同消费此弹窗；校验来自 [共享 schema](<../../../../../saas-server/src/modules/identity/schemas/admin-customer-api-key.schema.ts>)，提交走生成的 administration Action。

| 路径 | 职责 |
| --- | --- |
| [revoke-customer-api-key-dialog.tsx](<revoke-customer-api-key-dialog.tsx>) | 按目标密钥执行带原因的管理员撤销 |
| [revoke-customer-api-key-dialog.test.tsx](<revoke-customer-api-key-dialog.test.tsx>) | 确认、输入与失败反馈回归 |

改变撤销语义读 [账号管理服务](<../../../../../saas-server/src/modules/account/administration/README.md>)；内部管理员凭据界面见 [api 组件](<../api/README.md>)。
