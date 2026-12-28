# 密钥列表与撤销

为公共密钥管理器展示元数据、权限入口和撤销确认。

父级 `ApiKeysManager` 提供摘要及可用性；密钥行使用共享凭据容器，撤销调用生成 Action，成功后刷新服务端视图。

| 路径 | 职责 |
| --- | --- |
| [api-key-row.tsx](api-key-row.tsx) | 格式化密钥提示、日期与固定受众，并组合管理入口 |
| [revoke-api-key-dialog.tsx](revoke-api-key-dialog.tsx) | 确认撤销、执行变更并展示反馈 |
| [api-key-row.stories.tsx](api-key-row.stories.tsx) | 演示账户/团队元数据、禁用授权、取消后实际卸载与焦点恢复，以及失败后重试撤销 |

继续阅读：[权限编辑](../permissions/README.md)；[密钥服务](../../../../../../saas-server/src/modules/api-keys/README.md)。
