# 权限摘要与披露

为凭据行和新密钥交付显示 scope 摘要及可展开明细。

共享凭据容器与 secret reveal 消费本目录；摘要与资源/action 语义来自 API 领域，调用方可提供管理 scope 的描述。

明细使用完整不透明度的语义文字颜色，确保小字号 token 和 action 文字在明暗主题上保持对比度。

| 路径 | 职责 |
| --- | --- |
| [api-scope-disclosure.tsx](api-scope-disclosure.tsx) | 将权限集合归纳为摘要并展开网格 |
| [api-scope-grid.tsx](api-scope-grid.tsx) | 格式化 scope token、描述与读写样式 |
| [api-scopes.stories.tsx](api-scopes.stories.tsx) | 演示账户/团队完整授权、空授权、未知 scope 与键盘展开 |

继续阅读：[权限摘要规则](../../../../../saas-server/src/runtime/operation/scope-summary.ts)；[API 设计](../../../../../../docs/api/README.md)。
