# 初始化教程配图

这里保存 [服务接入教程](../services/README.md) 使用的图片。`setup-settings.png`、`setup-report.png` 和 `setup-preparation.png` 来自真实初始化工作台的浏览器截图，使用独立的示例配置和受控执行器；它们不表示任何提供方已经授权或初始化成功。

`email-paths.svg` 是邮件发送、平台收件与管理员恢复邮箱的关系图。配置含义和操作步骤由对应教程负责，图片不作为第三方控制台的操作凭据。

## 官方公开文档截图

两张图片均于 2026-11-03 使用 Playwright CLI 的独立、无登录 Chromium 会话直接截图，保存后已检查实际图片。仅浏览和滚动官方公开文档，没有编辑页面内容、登录账户、打开私人控制台、操作授权或显示任何个人身份/凭据。

| 文件 | 公开来源与画面 | 用途 |
| --- | --- | --- |
| [google-oauth-official.png](google-oauth-official.png) | [Google OAuth Web Server 指南：Create authorization credentials](https://developers.google.com/identity/protocols/oauth2/web-server?hl=en#creatingcred)，1280×960 | 识别 Clients → Create Client → Web application 及 redirect URI 步骤；截图中的 `localhost:8080` 是官方文档示例 |
| [github-cli-official.png](github-cli-official.png) | [GitHub CLI：gh auth login](https://cli.github.com/manual/gh_auth_login)，1280×900 | 解释默认浏览器授权、凭据存储与 SSH key 提示选项 |

这些图片记录的是截取时的官方文档，不是项目控制台截图或真实账户已完成接入的证明。页面可能更新；操作时以对应官方页面和本项目教程中的当前回调配置为准。原页面内容与品牌归各自提供方所有，来源保留在图片对应教程和本表中。没有使用用户的日常 Chrome 或 AppleScript，因为独立浏览器已能访问所需公开资料。
