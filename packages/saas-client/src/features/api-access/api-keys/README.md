# 公共 API Key 管理界面

为账户 API/MCP 设置和团队详情提供固定受众的密钥管理，展示服务端元数据及功能可用性。

`ApiKeysManager` 组合创建和管理组件，依赖凭据列表与服务端公开摘要；生成 Actions 调用密钥服务重新检查权限。

REST 示例的横向滚动代码块可通过键盘聚焦，使用本地化标题作为可访问名称。

| 路径 | 职责 |
| --- | --- |
| [api-keys-manager.tsx](api-keys-manager.tsx) | 组合列表、空态、容量与功能可用性反馈 |
| [rest-api-quickstart.tsx](rest-api-quickstart.tsx) | 展示 credential 自省请求和可复制 curl |
| [api-keys-manager.stories.tsx](api-keys-manager.stories.tsx) | 展示账户/团队、容量和可用性，以及不发送请求的 REST 片段复制 |
| [api-key.fixture.ts](api-key.fixture.ts) | 为组件场景提供原生日期元数据与序列化 Action 响应 |
| [creation/](creation/README.md) | 创建表单和一次性 secret 交付 |
| [management/](management/README.md) | 密钥行及撤销交互 |
| [permissions/](permissions/README.md) | 显式 scope 选择与全量替换 |
| [tests/](tests/README.md) | 密钥工作流和管理撤销的浏览器组件验证 |

继续阅读：[密钥服务](../../../../../saas-server/src/modules/api-keys/README.md)；[密钥场景](../../../../../../docs/api/key-scenarios.md)。
