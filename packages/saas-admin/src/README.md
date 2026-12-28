# Admin 浏览器源码

本目录提供应用可选择的管理 SPA。产品应用注入 locale、功能贡献和能力投影；共享客户端提供导航、Action 生命周期、session/config 状态及 cookie HTTP；领域服务通过生成的浏览器绑定供数。

| 直接入口 | 职责 |
| --- | --- |
| [app.tsx](app.tsx) | 消息加载、主题、会话与配置 bootstrap、AntD、查询缓存及一个 locale-basename data router；导出 `AdminApp` 和路由工厂 |
| [composition](composition/README.md) | 贡献契约、六组管理功能、导航标签类型和路径所有权校验 |
| [runtime](runtime/README.md) | screen loader、读取取消、错误映射、session 边界和懒加载适配 |
| [features](features/README.md) | 现有领域 screen、表格、表单、CMS 编辑器和同目录回归场景 |
| [testing](testing/README.md) | 显式路由输入、查询上下文和真实 provider 的测试 fixture |

管理首页仍是 `/admin`。CMS 集合复用同一个 router；原生数据库 POST 和邮件下载由宿主保留。生产浏览器代码只消费纯 React、共享策略/类型和生成的 HTTP 绑定；服务端授权、平台绑定及宿主协议不由此目录重新实现。

账户菜单在原生退出确认成功后调用共享 `clearSession({reason:"sign-out"})`，再整页导航到当前语言的公开首页。入口在该退出状态下立即卸载私有 router、销毁查询缓存并停止 bootstrap，不再竞争跳转登录页；普通会话失效仍执行原来的准入重定向。共享 session revision 继续阻止迟到的 bootstrap 恢复旧身份。

公开使用方式见 [包入口](../README.md)，修改边界见 [AGENTS](../AGENTS.md)。
