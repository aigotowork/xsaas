# 工作流共享 Action

为本仓库工作流复用依赖安装步骤，由 [deploy.yml](../workflows/deploy.yml) 中的各类检查和发布作业调用。

| 路径 | 职责 |
| --- | --- |
| [setup/](setup/README.md) | 安装 Node、pnpm，并恢复或安装锁定依赖 |

新增调用方时参考 [setup 的输入](setup/action.yml)；作业之间的先后关系由[工作流](../workflows/README.md)拥有。
