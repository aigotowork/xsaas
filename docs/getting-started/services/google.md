# Google：登录环境准备

> [文档地图](../../README.md) → [接入教程](README.md)

只有选择 Google 用户登录时才需要本教程。Google 登录、GA4 分析和 Google Cloud 管理授权属于不同能力；接入登录不需要 GA4 Measurement ID 或 Analytics API secret。

## 1. 选择 Cloud 项目和登录受众

用自己的 Google 账户打开 [Google Cloud Console](https://console.cloud.google.com/)，创建或选择该产品负责的项目。在 [Google Auth Platform](https://console.cloud.google.com/auth/overview)按控制台当前指引完成 Branding、Audience 和所需数据访问配置，填写真实应用信息和支持邮箱。

明确应用是内部组织使用还是对外开放。测试状态下，把实际测试账户加入允许的测试用户；正式对外开放时按 Google 的发布与验证要求处理。setup 不替用户发布同意屏幕或完成 Google 的审核。

## 2. 创建 Web OAuth 客户端

打开 [Clients](https://console.cloud.google.com/auth/clients/)，创建 **Web application** 客户端。用你自己的域名替换下表中的示例；生产回调没有 locale 前缀。

![Google 官方 OAuth 文档中的创建授权凭据步骤，公开页面真实截图](../assets/google-oauth-official.png)

来源：[Google 官方 Web Server OAuth 指南](https://developers.google.com/identity/protocols/oauth2/web-server?hl=en#creatingcred)，2026-11-03 在隔离浏览器中截取。图中展示 **Clients → Create Client → Web application** 和 redirect URI 的含义，是公开文档截图，不是私人项目控制台。图中的 `localhost:8080` 是 Google 文档示例；本模板使用下表中的端口与回调路径。

| 环境 | Authorized JavaScript origin | Authorized redirect URI |
| --- | --- | --- |
| 生产 | `https://app.example.com` | `https://app.example.com/api/auth/callback/google` |
| 本地默认端口 | `http://localhost:3000` | `http://localhost:3000/api/auth/callback/google` |

保持 origin、协议、端口与回调精确一致，保留仍在使用的条目。为了隔离产品和环境，可以建立独立客户端。不要使用旧的 `/sso/google/callback` 路径。

## 3. 私下提供客户端凭据

从控制台下载 Web 客户端 JSON，保存在 Git 忽略的私有位置；或将 `GOOGLE_CLIENT_ID` 与 `GOOGLE_CLIENT_SECRET` 放入忽略的根目录 `.env`。不要把 JSON 内容和 client secret 发到聊天中。

CLI 可以用 `--google-client ./client_secret_example.json` 指定文件。根目录只有一个 `client_secret_*.json` 时会自动发现；存在多个时须明确选择，向导可通过 `.env` 中的 `SETUP_GOOGLE_CLIENT` 指定路径。Client ID 与 client secret 应属于同一个客户端。

## 4. setup 的边界与验证

先在向导“私有配置”保存本机代理，再到“准备命令”选择“检查 Google 连通性”。此操作只请求固定的 Google 公开登录发现文档，15 秒超时，仅报告 HTTP 状态，不提交客户端凭据或发起 OAuth。连通成功不代表回调、受众或客户端凭据已经正确。

| 用户 / AI 准备 | setup 可以做 | setup 不负责 |
| --- | --- | --- |
| Cloud 项目、受众、OAuth 客户端、回调登记与凭据 | 导入所选客户端，检查生产回调，报告相应控制台入口，按支持规则同步 ID 与私钥 | 创建 Google 项目、编辑控制台、发布受众、自动完成登录或审核 |

在向导检查报告中处理缺少的输入；应用配置并通过 GitHub Actions 发布后，用实际测试账户走完登录并返回 dashboard。存在凭据或回调检查通过，都不能替代浏览器登录验收。

`redirect_uri_mismatch`：检查协议、域名、端口、完整路径及当前运行版本的 origin。用户被拒绝：检查受众、测试用户、组织策略和渠道开关。按钮不出现：检查成对配置和有效功能开关，见 [配置说明](../../configuration.md)。

本教程给出实际控制台入口和操作路径；Google 账户内的 Branding、Audience、Clients 页面需要项目权限，没有使用或生成私人账户页面截图。需要识别向导中的输入区域时，参考下方真实本地截图；截图使用隔离的合成配置，不证明 Google 项目已创建或授权。

![本地向导私有配置编辑界面，合成项目](../assets/setup-settings.png)

需要 GA4 时，另读 [Analytics 初始化](../../analytics/setup.md)；需要 GitHub/OIDC 登录时看 [setup 的认证准备](../../setup.md#credentials-to-prepare-once)。
