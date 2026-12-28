# 邮件：发信、平台收件箱与管理员邮箱

> [文档地图](../../README.md) → [接入教程](README.md)

模板已经实现发信和平台收件箱。发信使用 Cloudflare Email Sending；平台收件使用 Cloudflare Email Routing 把邮件交给 Worker。setup 准备发信配置，但不会自动建立收件路由，也不会为运营人员创建一个可登录的邮箱。本地模拟成功不等于真实邮件已经投递。

## 1. 区分三种邮箱身份

| 身份 | 示例与配置 | 谁接收 / 管理 |
| --- | --- | --- |
| 产品发件人 | `no-reply@notifications.app.example.com`，`EMAIL_FROM` / `EMAIL_FROM_NAME` | Email Sending 负责发信；这个地址本身不是登录邮箱 |
| 用户回复 / 客服地址 | `support@example.com`，向导回复邮箱 / `--email` → `EMAIL_REPLY_TO` | 初期可用现有可收信邮箱；要进入平台后台，必须另外配置 Routing → 本 Worker |
| 首位管理员登录邮箱 | 现有且可独立恢复的个人或组织邮箱，`--admin-email` | 运营人员使用自己的邮件服务接收验证和密码重置；与客服收件地址、管理员权限分别配置 |

不要只因为某个地址已填入 `EMAIL_REPLY_TO`，就认为它已经能收信或会出现在后台。已有外部邮箱可以继续收用户回复；这时邮件停留在外部邮箱，平台不会通过 IMAP/POP3 读取。管理员应使用在应用故障或未部署时仍可登录的真实邮箱，避免把唯一的账户恢复路径依赖于尚未接通的产品收件箱。

## 2. 确认发件身份

| 设置 | setup 默认方案 | 用户需要确认 |
| --- | --- | --- |
| 发送子域 | `notifications.<生产 hostname>` | 属于目标生产 zone，可配置 DNS |
| 发信地址 | `no-reply@notifications.<生产 hostname>` | 用户收到邮件时看到的地址 |
| 发件名称 | 资源项目名 | 是否适合作为真实产品名称 |
| 回复地址 | 向导回复邮箱 / `--email` | 外部邮箱必须真实可收信；平台收件箱需要下文的 Routing 配置；与管理员权限无关 |
| 允许发信地址 | 保留既有地址并加入所选发件地址 | 与实际发送身份一致 |

默认值适合建立第一条投递路径。需要其他发件身份时，在执行前说明选择；当前 CLI 会按项目目标投影默认 sender。自定义值需在完成 setup 后按 [配置说明](../../configuration.md)审阅并维护 Wrangler 配置，再次运行 setup 时重新核对，不能认为界面未提供的字段已被自动保留。

## 3. 准备发信域

按 [Cloudflare 教程](cloudflare.md)确认账户与域名权限。账户如提示 Email Sending 产品激活、账单或条款步骤，由账户负责人在 Dashboard 完成。准备发送子域，并按平台指引核对认证 DNS 状态。

setup 会检查并准备目标子域及绑定，能够完成的 DNS 修复由实际 provider 能力决定；仍需人工处理的部分会列在报告中。不要用其他产品或旧模板域名下已启用的邮件功能代替目标域名验证。

## 4. 启用平台收件箱

确认要把哪个客服地址交给产品处理，再在 [Cloudflare Dashboard](https://dash.cloudflare.com/) 选择该地址域名所在的 zone，进入 **Email → Email Routing**（部分控制台显示 **Email Routing**）。启用前检查现有 MX 和邮箱用途；现有企业邮箱的收件迁移需要单独审阅。

1. 按控制台指引准备 Routing 的 DNS，并确认服务启用。
2. 在 **Routing rules / Email Workers** 创建客服地址规则，动作选择 **Send to a Worker**，选择实际部署的产品 Worker。保存地址要与 `EMAIL_REPLY_TO` 一致。
3. 启用支持 `support+<token>@example.com` 的 subaddressing / plus 地址规则，并验证它们也进入同一个 Worker。不需要为了本模板开启整个域名的 catch-all。
4. 发布代码和迁移，确认既有 D1、R2、`SCHEDULER_QUEUE` 绑定及邮件解析调度可用；setup 中存在地址或绑定不代表 Routing 已连接。

模板在 Worker `email()` 入口读取 MIME 原件，先存 R2 与 D1 收件记录，再通过 Queue 异步解析正文、附件和往来。持久化失败会拒收，不应宣称平台必然自动重试。后台可以阅读往来并在之后回复；回复使用 Email Sending，带有往来定位的 plus 地址。它不是传统邮箱账号，也不是只在原始 SMTP 请求中即时 `reply()` 的转发脚本。

![发信、平台收件与独立管理员邮箱的关系示意图](../assets/email-paths.svg)

这是依据当前实现绘制的流程示意图，不是 Cloudflare 控制台截图。完整契约与限制见 [邮件领域](../../communications/email.md#threading)，原生入口见 [Worker](../../../apps/starter/host/worker-entrypoint.ts) 与 [入站适配器](../../../packages/saas-server/src/modules/email/inbound/worker.ts)。

## 5. 分别验证发信和收件

检查配置、审阅计划、执行准备并复查。通过 GitHub Actions 发布后，使用实际收件地址验证注册验证邮件或密码重置邮件，检查 From、Reply-To 和链接域名，完成对应账户流程。

启用平台收件后，从一个独立外部邮箱向客服基础地址发信，在后台确认正文、附件和收件状态。再从后台回复，并从外部邮箱继续回复实际收到的 plus 地址，确认回到同一往来。仅发出一封认证邮件不能验证入站 Routing。

![本地向导配置检查报告，合成项目和受控检查结果](../assets/setup-report.png)

上图是真实向导的受控检查截图，不是邮件已真实收发的凭证。收不到认证邮件时查发送子域、认证 DNS 与投递错误；外部邮箱已收但后台没有时查 Routing、目标 Worker、plus 地址、R2/D1 持久化与解析任务。避免连续重发代替定位。模板的 `test@test.com` 开发账户不用于生产验证。业务边界见 [通信模块](../../communications/README.md)。
