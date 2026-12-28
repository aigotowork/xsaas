# GitHub：工具、账户与部署仓库

> [文档地图](../../README.md) → [接入教程](README.md)

目标是让 setup 能以正确身份管理项目仓库和 Actions 配置。网站的 GitHub 用户登录是另一项可选能力。

## 1. 安装并登录 gh

先运行 `gh --version`。未安装时使用 [GitHub CLI 官方安装说明](https://cli.github.com/)；macOS 使用 Homebrew 时可运行 `brew install gh`，Windows 使用 `winget install --id GitHub.cli`，Linux 按官网选择发行版。

向导中的“准备命令”可以检查工具和授权状态；教程命令旁的按钮会打开对应操作，仍需点击“开始浏览器授权”。也可以在自己的私有终端执行：

```sh
node --version
pnpm --version
gh auth login --hostname github.com --web --git-protocol https --skip-ssh-key
gh auth status --hostname github.com
```

使用 GitHub.com 的浏览器 / 设备码流程，确认网页中的用户名和授权对象。这里固定使用 HTTPS，不创建或上传 SSH key。完成后运行“检查账户状态”，核对报告中的用户名，再点击“重新检查 setup”。不要添加 `--show-token`。常规浏览器登录已经足够，不必为 setup 另外创建个人访问 token。

![GitHub CLI 官方 gh auth login 手册，公开页面真实截图](../assets/github-cli-official.png)

来源：[GitHub CLI 官方登录手册](https://cli.github.com/manual/gh_auth_login)，2026-11-03 在隔离浏览器中截取。图中说明默认浏览器授权、凭据存储与 `--skip-ssh-key`；它不是已登录账户或设备批准页面。手册也列出其他认证方式，向导固定使用上面的浏览器命令。

![本地向导准备命令面板，合成项目和受控命令输出](../assets/setup-preparation.png)

上图是真实本地向导截图，使用合成项目与受控命令适配器；不是 GitHub 授权网页，也不证明真实账户已授权。面板保留有上限的输出，可取消本机命令，关闭后仍能返回查看。已经在 GitHub 网页授予的权限，需要在 GitHub 的 **Settings → Applications → Authorized OAuth Apps** 撤销；取消命令不会撤销既有授权。

网络失败时，打开向导的私有配置，检查 `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY`，保存后再运行状态检查。保存只修改本机忽略的 `.env`，不能替代 GitHub 网页授权。CLI 找不到时先完成安装；面板不执行安装命令或任意 shell。

## 2. 选择仓库与权限

确定 `OWNER/REPO`，例如 `your-org/my-app`。已有仓库可运行：

```sh
gh repo view OWNER/REPO --json nameWithOwner,url,viewerPermission
```

替换示例后检查仓库身份和权限。需要有创建仓库、配置 Actions secrets/variables 的权限；组织的 SSO、仓库创建限制或安全策略可能需要组织管理员处理。仓库尚不存在时，setup 能创建私有仓库，不必事先手工建一个。

## 3. 明确谁负责什么

| 项目 | 用户 / AI 准备 | setup 行为 |
| --- | --- | --- |
| gh 安装与浏览器授权 | 用户完成安装、登录及组织授权；AI 可检查状态 | 使用现有 gh 授权，不导出其 token |
| 项目仓库 | 用户确认 OWNER/REPO 与所属组织 | 发现现有仓库，缺少时创建私有仓库 |
| Actions 部署凭据 | 用户按 [Cloudflare 教程](cloudflare.md)提供长期 API token | 补充缺少的 `CLOUDFLARE_API_TOKEN` secret；保留已有 secret |
| Actions 公开配置 | 用户选择目标和功能 | 同步受支持的账户/zone、构建变量等 |
| git 提交、推送和应用发布 | 审阅变更并明确授权 | setup 不提交、不推送、不部署应用代码 |

`gh` 授权、网站 GitHub OAuth、站点统计的 `GITHUB_TOKEN`、Actions 内置 `GITHUB_TOKEN` 和 Cloudflare API token 是不同的凭据。模板 `.env` 中的可选 `GITHUB_TOKEN` 只为站点仓库统计提高限额，不是 setup 的必填项。

## 4. 检查与恢复

运行向导的“检查配置”，或在明确目标后使用 `pnpm run setup --check`。应用计划后，可用 `gh secret list --repo OWNER/REPO` 检查 secret 名称；不要读取或输出凭据值。变量是否同步看 setup 的报告。

出现权限错误时先核对 `gh auth status`、仓库所属账户、组织 SSO 和仓库管理权限。已有 Actions secret 只能确认名字，setup 不读取其值，也不会据此证明它仍有效。配置就绪后进入 [生产准备](../production.md)，由现有 [工作流](../../../.github/workflows/deploy.yml)发布。

如果还需要网站支持“通过 GitHub 登录”，另建 [GitHub OAuth App](https://github.com/settings/developers)，提供 `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`，登记 `/api/auth/callback/github`；具体回调与本地隔离见 [setup](../../setup.md#credentials-to-prepare-once)。
