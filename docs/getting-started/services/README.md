# 服务接入教程

> [文档地图](../../README.md) → [初始化流程](../README.md)

按当前目标选择教程。每篇都按“准备前提 → 用户操作 → setup/AI 分工 → 验证 → 排错”组织。向导里的教程抽屉读取这里的原文，不维护第二份步骤。

| 服务 | 什么时候读 | 用户准备 | setup 可以处理 | 暂时不需要 |
| --- | --- | --- | --- | --- |
| [Cloudflare](cloudflare.md) | 准备云环境 | 账户、已接入的域名、授权与长期 API token、必要产品激活 | 发现并创建/复用资源、写绑定与同步配置 | 外部 S3 凭据 |
| [GitHub](github.md) | 准备部署仓库 | 安装 gh、登录、有权限的 OWNER/REPO | 创建缺少的私有仓库、配置 Actions 变量和缺少的部署 secret | 仓库统计 token、网站 GitHub OAuth（除非启用） |
| [Google](google.md) | 要用 Google 登录 | Cloud 项目、Web OAuth 客户端、同意屏幕、回调和私有凭据 | 导入客户端、检查回调、同步支持配置 | GA4、Google 管理员 service account |
| [Stripe](stripe.md) | 要验证收费 | 测试账户/沙箱与应用密钥 | 按目录准备测试价格、门户与 webhook | live 收费配置（需单独上线准备） |
| [邮件](email.md) | 要验证真实投递 | 发件身份、回复邮箱、必要账户/DNS 操作 | 准备 Email Sending 子域和绑定，报告待办 | 独立 SMTP 服务 |
| [Analytics](../../analytics/setup.md) | 明确需要采集 | 环境独立的 GA4 Web stream、同意策略 | 同步支持的非敏感配置 | MP secret（仅浏览器采集不需要） |

安装命令是用户可执行的示例。AI 先检查工具是否存在，使用当前系统的官方安装方式；已经安装或授权的步骤不重复。私钥通过忽略的 `.env`、环境变量或受支持的隐藏输入提供，不放进聊天或教程示例。
