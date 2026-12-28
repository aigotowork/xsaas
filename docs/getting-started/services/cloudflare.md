# Cloudflare：账户、域名与授权

> [文档地图](../../README.md) → [接入教程](README.md)

云端初始化依赖正确账户中的域名 zone。本地体验可以先使用 [本地模拟绑定](../local-development.md)，不用提前完成本教程。

## 1. 账户与域名

在 [Cloudflare Dashboard](https://dash.cloudflare.com/)选择目标账户。确认生产 hostname 属于该账户中的 zone；没有接入域名时，先按平台指引添加域名并完成必要的 DNS/nameserver 操作。拥有域名和有权访问别的账户，不代表当前授权可以管理它。

确定资源项目名与生产域名。首次 fork 不沿用模板的账户、资源 ID 和域名；setup 根据选择发现目标，已有显式账户/zone 限制必须匹配。

## 2. 工具与凭据

Wrangler 已随项目依赖安装。CLI 用户在私有终端执行：

```sh
pnpm exec wrangler login --device --browser=false
pnpm exec wrangler whoami
```

向导“准备命令”提供相同的固定操作。点击“开始浏览器授权”后，打开输出中的 Cloudflare 链接，输入设备码，在自己的浏览器确认账户和权限，再返回面板查看结果。项目自带的 Wrangler 支持 `--device`，不需要本机回调；`--browser=false` 让 CLI 显示链接，不自动操作浏览器，适用于远程机器。

授权完成后点击“检查账户状态”，再“重新检查 setup”。已有 API token 时，`whoami` 可能显示 token 对应身份；它用于确认当前有效身份，不单独证明 OAuth 状态。网络失败先检查向导中的私有代理设置。CLI 退出码为 0 只代表本次命令完成，仍需核对目标账户和 zone。

Wrangler 浏览器授权用于本地资源操作；CI 需要独立的长期 API token。AI 直接操作生产资源时，先按 [部署技能](../../../.agents/skills/prepare-cloudflare-production-deployment/SKILL.md)完成 MCP 的账户发现与授权规则，不默认把另一条操作路径视为已授权。取消本机命令不撤销已经授予的 Cloudflare OAuth 权限。

![本地向导私有配置编辑界面，合成项目](../assets/setup-settings.png)

上图是真实本地向导截图，使用隔离的合成配置；不是 Cloudflare Dashboard。这里只提供本机配置编辑，实际产品启用、账户条款和浏览器批准由账户负责人完成。

打开 [API Tokens](https://dash.cloudflare.com/profile/api-tokens)，从 **Edit Cloudflare Workers** 模板创建 token，按 [setup 权限表](../../setup.md#credentials-to-prepare-once)补全所需产品权限，并限定正确账户与 zone。用户创建并私下提供真实 token；setup 不生成 token，也不会把 Wrangler OAuth token 当作长期部署密钥。

如果根目录 `.env` 不存在，复制 `apps/starter/host/.env.example`；已有文件保留。把 `CLOUDFLARE_API_TOKEN` 放入被忽略的 `.env` 或私有环境，勿把值贴到聊天中。认证还需要独立且稳定的 `AUTH_SECRET`，见 [信息准备](../preparation.md)。

## 3. 执行分工

| 环节 | 用户 / AI 决定 | setup 执行 |
| --- | --- | --- |
| 账户、域名与资源名 | 确认归属、命名和影响 | 只读发现后展示目标 |
| D1、KV、R2、Queue、Worker | 确认计划 | 按名字创建或复用，保存绑定；KV 复用既有命名空间 |
| Turnstile | 核对生产 hostname 与 widget | 检查/创建或复用；必要权限不足则报告人工步骤 |
| Email Sending | 确认发信身份、完成产品或 DNS 操作 | 准备生产子域及配置；[邮件教程](email.md)解释默认值 |
| 产品激活、账单与账户审批 | 由账户负责人在 Dashboard 完成 | 报告阻碍，不代替用户接受账户条件 |
| 配置与类型 | 审阅文件变更 | 写 Wrangler 配置、生成类型、应用已有迁移、同步支持的 secret |

## 4. 验证与排错

在向导中检查配置，核对账户、zone 和 hostname。确认计划后执行，再以相同目标复查。权限错误时检查 token 的账户/zone 范围与缺少的具体权限；产品未启用时只处理报告指明的 Dashboard 步骤。

R2 的 S3 凭据只用于额外的导入/备份工具，不能替代管理 API token；Cloudflare Images 也是独立产品。一个非必要 Images 提示不代表所有存储初始化失败。完整的重试语义见 [setup 恢复](../../setup.md#results-and-recovery)。
