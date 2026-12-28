# GitHub 自动化

由 GitHub 在推送到 `main` 时加载的验证、构建与部署配置。各作业使用同一依赖准备 Action；应用部署仍由工作流协调。

| 路径 | 职责 |
| --- | --- |
| [actions/](actions/README.md) | 仓库内复用的 composite Action |
| [workflows/](workflows/README.md) | 检查、产物留存和 Cloudflare 发布依赖图 |
| [ISSUE_TEMPLATE/](ISSUE_TEMPLATE/README.md) | GitHub Issue 模板（Bug 报告与功能提案） |
| `PULL_REQUEST_TEMPLATE.md` | Pull Request 检查清单与变更说明模板 |

修改云端输入与发布接线前读[生产准备](../docs/getting-started/production.md)；命令的实际定义见 [package.json](../package.json)。
