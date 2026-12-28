# 账户会话管理

展示当前账号会话及设备、认证方式、时间信息，并允许撤销会话。

客户端通过生成的私有 `getMySessionsAction()` 读取当前账号的原生会话视图，由现有账户服务和 UA 解析器提供浏览器、系统版本与设备厂商、型号。缺失字段使用既有本地化提示；公开 bearer `listMySessions` DTO 保持原有隐私裁剪。撤销继续调用同一 sessions 操作组并刷新 HTTP 读取。

| 路径 | 职责 |
| --- | --- |
| [../settings-screens.tsx](../settings-screens.tsx) | 会话 HTTP 读取、加载与失败反馈 |
| [sessions.client.tsx](sessions.client.tsx) | 格式化会话卡片、确认撤销并刷新视图 |
| [sessions.client.test.tsx](sessions.client.test.tsx) | 保留已知 UA 详情，按字段处理部分或完全缺失的解析结果 |

继续阅读：[账户领域](../../../../../saas-server/src/modules/account/README.md)；[私有账户契约](../../../../../saas-server/src/contracts/browser/account.ts)；[公开会话操作契约](../../../../../saas-server/src/contracts/public/me.ts)；[身份设计](../../../../../../docs/identity/README.md)。
