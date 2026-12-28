# 应用侧栏与工作区切换

为 dashboard、settings 和个人通知布局提供一致的工作区导航与用户菜单。

布局传入服务端会话和计费开关；侧栏随后读取 session store，导航数据按角色、工作区模式和功能生成，切换通过生成的 workspace Action 完成。

| 路径 | 职责 |
| --- | --- |
| [app-sidebar.tsx](app-sidebar.tsx) | 组合工作区选择、主导航与用户菜单 |
| [app-sidebar-data.ts](app-sidebar-data.ts) | 从会话、角色和工作区策略构造导航数据 |
| [app-sidebar-data.test.ts](app-sidebar-data.test.ts) | 核对不同模式与角色下的导航可见性 |
| [nav-main.tsx](nav-main.tsx) | 呈现带折叠子项的主导航 |
| [nav-user.tsx](nav-user.tsx) | 组合账号入口、语言、主题与退出操作 |
| [team-switcher.tsx](team-switcher.tsx) | 选择个人/共享工作区及创建入口 |
| [shell.stories.tsx](shell.stories.tsx)、[shell.fixture.ts](shell.fixture.ts) | 真实侧栏组合、设置折叠、成员身份状态、菜单及工作区拒绝回滚的受控场景 |

工作区乐观选择失败时恢复提交前的选择；身份加载占位不呈现可点击按钮。场景替换生成 Action 与框架导航并还原 session store，不证明真实授权、持久化、退出或语言偏好保存。导航只呈现已接入的应用目的地。

拒绝回滚场景还等待真实菜单卸载、触发器关闭和焦点返回后完成，让原生可访问性扫描检查已完成的关闭状态。

继续阅读：[工作区策略](../../../../saas-server/src/modules/workspaces/README.md)；[工作区模式说明](../../../../../docs/identity/workspaces.md)。
