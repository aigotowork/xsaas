# CI 依赖准备

[deploy.yml](../../workflows/deploy.yml) 通过本地 composite Action 为各作业建立一致的 Node 与 pnpm 环境。

| 文件 | 职责 |
| --- | --- |
| [action.yml](action.yml) | 声明版本输入、依赖缓存键及锁文件安装流程 |

缓存命中时直接复用 `node_modules`；未命中时恢复 pnpm store，再执行冻结锁文件安装。缓存身份包含平台、Node 和 workspace 清单。

修改输入或缓存范围从该声明开始；整体 CI 依赖关系见[工作流入口](../../workflows/README.md)。
