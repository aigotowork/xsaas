# 客户端共享状态

用 Zustand 保存会话投影、公开配置和导航开合状态，供根 hydration 与界面读取。

服务端 session/config reader 提供快照，根运行时写入 store，hooks 与页面消费；会话权限的最终判断仍在服务端能力边界。

| 路径 | 职责 |
| --- | --- |
| [session.ts](<session.ts>) | 会话 hydration、刷新标记、已确认退出生命周期及团队角色/权限选择 |
| [public-config.ts](<public-config.ts>) | 公开配置快照和认证功能可用性投影 |
| [nav.ts](<nav.ts>) | 导航开合状态 |
| [session.test.ts](<session.test.ts>)、[public-config.test.ts](<public-config.test.ts>) | hydration 和公开认证功能投影验证 |

刷新策略见[use-fetch-session](../../hooks/use-fetch-session.ts)，服务端身份入口见[auth](../../../../saas-vinext/src/utils/auth.ts)，公开配置类型见[config contracts](../../../../../apps/starter/config/contracts.ts)。

`clearSession({reason:"sign-out"})` 仅在原生退出成功后调用，一次更新清空身份、递增 revision 并记录 `sessionExit:"sign-out"`。产品与管理准入仍立即卸载私有内容，但公共首页文档导航完成前不再竞争跳到登录页，也不启动新会话读取。匿名结果和无参数清除保留该退出状态；真实非空会话写入或新文档初始状态才将其重置。普通 `clearSession()` 不产生退出标记，过期、撤销和冷匿名准入继续遵守原守卫。
