# 密钥创建与一次性交付

把受众固定的创建表单与新密钥明文交付留在同一个对话框中。

父级 `ApiKeysManager` 使用公共创建组合；内部对话框协调提交与交付状态，表单调用生成的 create Action，scope 与校验来自共享能力。

提交中或交付 secret 时，通过 Base UI 的取消契约拒绝关闭请求；明确确认后清除 secret 并关闭。到期菜单将本地化标签传给真实 listbox，场景覆盖关闭、焦点恢复和再次打开。

公共创建组合可通过 `onCommitted(PublicApiKeySummary)` 通知调用方保存安全元数据：字段来自同一生成创建结果，日期恢复为原生 Date，未知字段和 secret 不越过此回调。表单保留完整的生成结果类型；弹窗内的 secret 和交付生命周期不外提。回调本身不刷新，用户确认后才触发原有读取刷新。失败创建保留草稿，不发布元数据或重放操作。

| 路径 | 职责 |
| --- | --- |
| [create-api-key-dialog.tsx](create-api-key-dialog.tsx) | 组合公共创建、白名单元数据回调和确认后的读取刷新 |
| [create-api-key-form.tsx](create-api-key-form.tsx) | 校验名称、到期和显式权限并提交创建 |
| [api-key-creation-dialog.tsx](api-key-creation-dialog.tsx) | 管理草稿、提交中与一次性交付状态 |
| [api-key-expiry-select.tsx](api-key-expiry-select.tsx) | 展示有界到期选项与永不过期选择 |
| [api-key-secret-panel.tsx](api-key-secret-panel.tsx) | 显示、复制 secret 并确认完成 |
| [api-key-secret-reveal.tsx](api-key-secret-reveal.tsx) | 组合公共 secret、权限摘要和 REST/MCP 接入说明 |
| [api-key-creation.stories.tsx](api-key-creation.stories.tsx) | 使用真实表单、受控 Action 和剪贴板演示校验、失败重试及一次性交付 |
| [api-key-expiry-select.stories.tsx](api-key-expiry-select.stories.tsx) | 在真实 Form 上下文中切换到期天数、永不过期与禁用状态 |

继续阅读：[共享输入 schema](../../../../../../saas-server/src/modules/identity/schemas/api-key.schema.ts)；[密钥系统](../../../../../../../docs/api/key-system.md)。
