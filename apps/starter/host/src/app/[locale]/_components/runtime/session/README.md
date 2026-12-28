# 页面会话同步

连接服务端会话快照、浏览器 session store 和邮箱验证反馈。

dashboard、settings、admin 与通知布局使用 `SessionHydrator`；根壳挂载 `SessionClientSync` 和延后加载的 `SessionFeedback`，读取与认证规则由共享会话能力负责。

| 路径 | 职责 |
| --- | --- |
| [session-hydrator.tsx](session-hydrator.tsx) | 按稳定快照键将服务端会话注入 store |
| [session-hydrator.test.ts](session-hydrator.test.ts) | 核对快照键与重复注入判断 |
| [session-client-sync.tsx](session-client-sync.tsx) | 初始挂载、重新聚焦和可见性变化时刷新会话 |
| [session-feedback.tsx](session-feedback.tsx) | 延后加载邮箱验证反馈 |
| [email-verification-dialog.tsx](email-verification-dialog.tsx) | 根据会话和路径展示验证邮件重发交互 |
| [email-verification-dialog.stories.tsx](email-verification-dialog.stories.tsx) | 真实即时/延后提醒、重发与冷却、拒绝后重试、已验证/绕过路径及宿主 spy 隔离 |

邮箱提醒拥有其内部标题层级：Dialog 标题为二级，开发模式提示通过原生 `aria-level` 声明为三级；提示内容、重发冷却和拒绝后的恢复仍由原组件协调。

继续阅读：[客户端会话 store](../../../../../../../../../packages/saas-client/src/runtime/state/session.ts)；[服务端认证入口](../../../../../../../../../packages/saas-vinext/src/utils/auth.ts)；[身份设计](../../../../../../../../../docs/identity/README.md)。
