# Admin 功能贡献

本目录将应用选择的管理任务组合为一份 screen 集合，同时供路由和导航使用。产品在自己的 `admin/src/routes.tsx` 选择贡献；[AdminApp](../app.tsx) 建立上下文并装配 router；[features](../features/README.md) 提供实际界面与 HTTP 读取。

| 文件 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 定义功能、screen、loader 输入、路由上下文和导航分组；screen 使用 `load` 或 `createRoute` 中的一种实现 |
| [features.ts](features.ts) | 声明 identity、billing、CMS、support、discovery、platform；CMS 集合和导航来自所选应用配置 |
| [compose.ts](compose.ts) | 组合器协调功能选择；私有函数分别校验/物化实现与登记归一化路径归属，最后按能力投影 |
| [labels.ts](labels.ts) | 定义共享功能导航使用的回调；CMS 翻译键类型取自原生 helper，应用壳绑定已安装贡献所需的消息 |
| [shell.tsx](shell.tsx) | 应用显式提供账户去向、功能 labels 和集合路径 aliases；缺省只有空账户链接 |
| [compose.test.ts](compose.test.ts) | 覆盖功能选择、路径冲突、实现契约及嵌套路由边界 |
| [routes.test.tsx](routes.test.tsx) | 用独立兼容 fixture 覆盖旧 URL、CMS 路由、静态路径优先级和缺失功能的 404 |

内部路径保留 `/admin/...`，locale basename 由应用入口持有。能力筛选只决定页面与菜单贡献；每次 HTTP 操作仍执行服务端准入。读取和状态生命周期见 [runtime](../runtime/README.md)，返回 [源码入口](../README.md)。

所有已安装 screen 都先经过实现、挂载和完整嵌套路径校验，再筛选能力；禁用 screen 仍不能隐藏重复或越界声明。自定义 route factory 每次组合只执行一次，返回的 screen 使用同一个已物化 route，重复装配不重调原 factory。原生测试保留参数名、大小写、尾斜线、pathless/index、越界与嵌套冲突负例，并覆盖禁用能力下相同的拒绝顺序。

仅使用 `composeAdminFeatures` 和贡献类型的应用可以提供自己的 screen 与管理壳。共享组合契约保持结构化回调能力，所选管理壳负责绑定消息资源。Starter 壳通过 `satisfies AdminNavigationLabels` 检查完整功能描述符，并显式提供用户详情到用户列表的 alias；Example 贡献使用自身的导航组件，只选择共享 shell、账户/主题/退出文案与自身业务，不安装完整用户管理或 CMS 消息。共享侧栏不导入应用的 `ADMIN_USERS_PATH`，只有显式 alias 且目标可见时才选择对应集合。原生 Ant Design 的组件语言支持表独立于应用所服务的 locale 子集。
