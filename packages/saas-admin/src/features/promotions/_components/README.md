# 营销运营组件

提供活动编辑与发布、代码批次、Stripe 资源操作和奖励恢复的工作区界面。

[营销页面](<../screen.tsx>) 传入已授权活动和管理员 ID；组件通过 [admin-promotions Actions](<../../../../../../apps/starter/generated/actions/admin-promotions.ts>) 消费领域能力，复用 promotion schema 和管理表单映射。

| 路径 | 职责 |
| --- | --- |
| [workspace.tsx](<workspace.tsx>) | 按营销对象组织页签并保留未激活页签内容 |
| [campaign-table.tsx](<campaign-table.tsx>) | 活动列表、分页、编辑与发布/状态操作 |
| [campaign-editor.tsx](<campaign-editor.tsx>) | 活动条款、规则、奖励和预览编辑 |
| [fields.tsx](<fields.tsx>) | 共享字段呈现与校验反馈 |
| [referral-payment-fields.tsx](<referral-payment-fields.tsx>) | 推荐付款规则字段 |
| [promotion-codes.tsx](<promotion-codes.tsx>) | 批次与代码查询、详情及禁用 |
| [code-batch-form.tsx](<code-batch-form.tsx>) | 代码签发、原请求草稿、找回和差异结果 |
| [stripe-resources.tsx](<stripe-resources.tsx>) | 折扣资源列表、详情及同步/禁用/恢复 |
| [stripe-resource-form.tsx](<stripe-resource-form.tsx>) | 经资源上下文校验的创建/导入表单 |
| [reward-recovery.tsx](<reward-recovery.tsx>) | 奖励查询与恢复重试 |

业务合同见 [promotion contracts](<../../../../../saas-server/src/modules/promotion/contracts.ts>)；表单转换见 [管理表单映射](<../../../../../saas-server/src/modules/administration/promotion/forms.ts>)，呈现验证见 [本地测试](<../_tests/README.md>)。

## Component scenarios

[Campaigns and rewards](<promotion.stories.tsx>) exercises unpublished activation refusal, native referral ratio fields, preview invalidation, drawer focus, retained tab filters and original-reward retry. [Provider operations](<resources.stories.tsx>) exercises original unknown-operation recovery, readonly verified scope, product options and fail-closed unavailable context. [Code issuance](<codes.stories.tsx>) restores a native saved request without submitting, reads its exact original key and distinguishes disabled batches from individual code state.

[Native fixtures](<scenarios/promotion.fixture.ts>) are synthetic; [typed Action substitutes](<scenarios/admin-promotions.actions.preview.ts>) retain real hooks and external-effect isolation. Browser sessionStorage uses synthetic staff identities and restores previous values. These stories do not establish staff admission, D1 limits/atomicity, Stripe verification or cross-device recovery. The shared host scans final interaction states at desktop/mobile widths; observed results remain in the remediation Task.
