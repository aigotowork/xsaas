# 管理控制台

承载 `/admin` 下的管理员页面、统一外壳与领域工作区；后台首页是用户列表。

[AdminApp](../app.tsx) 组合消息、主题、真实 HTTP session/config bootstrap、AntD、查询缓存和一个 data router。每个 `screen.tsx` 导出显式 `loadScreen`，通过生成的 cookie HTTP 读取原生数据，再组合现有界面；表单和表格使用共享浏览器 Action/导航适配。功能、URL 与菜单由 [composition](../composition/features.ts) 声明。

| 路径 | 职责 |
| --- | --- |
| [AdminApp](../app.tsx) | 消息、会话 bootstrap、provider 与完整 router |
| [screen.tsx](<screen.tsx>) | 用户列表首页和本地化标题 |
| [_components/](<_components/README.md>) | 控制台与身份、团队、凭据等业务组件 |
| [_layouts/](<_layouts/README.md>) | 统一外壳和页面空间模式 |
| [analytics/](<analytics/README.md>) | 分析场景、事件契约和查询配方 |
| [api/](<api/README.md>) | 当前管理员的内部 API 凭据与端点 |
| [api-keys/](<api-keys/README.md>) | 客户 API Key 查询、撤销与审计 |
| [billing/](<billing/README.md>) | 计费运营与商品、购买、发放工作区 |
| [blocked-emails/](<blocked-emails/README.md>) | 注册邮箱与域名限制 |
| [cms/](<cms/README.md>) | 内容、媒体、标签与导航管理 |
| [config/](<config/README.md>) | 安全配置诊断和运行时开关 |
| [database/](<database/README.md>) | 数据库字典、查询场景与 Studio |
| [debug/](<debug/README.md>) | 旧诊断 URL 的授权重定向 |
| [feedback/](<feedback/README.md>) | 反馈处理与联系用户 |
| [jobs/](<jobs/README.md>) | 调度记录和 Queue 观测 |
| [mail/](<mail/README.md>) | 平台邮箱、发信与运维 |
| [notifications/](<notifications/README.md>) | 站内通知发布和收件范围 |
| [oauth-apps/](<oauth-apps/README.md>) | OAuth 客户端注册管理 |
| [promotions/](<promotions/README.md>) | 营销活动、代码、折扣资源和奖励恢复 |
| [resources/](<resources/README.md>) | 配置解析出的外部资源入口 |
| [seo/](<seo/README.md>) | 页面目录、sitemap 和检查 |
| [system/](<system/README.md>) | 系统维护和缓存操作 |
| [teams/](<teams/README.md>) | 个人及共享工作区列表与详情 |
| [users/](<users/README.md>) | 用户详情路由 |

调整外壳和页面模式读 [后台设计](<../../../../docs/admin-console/README.md>)；CMS 内容集合的客户端导航边界见 [工作区设计](<../../../../docs/admin-console/client-workspace.md>)。
