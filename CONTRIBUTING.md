# 参与贡献

本仓库既是可部署的 SaaS 模板，也是多应用共享基座。改动前先读 [AGENTS.md](AGENTS.md)（仓库规则）与 [文档地图](docs/README.md)；常见任务的文件、命令与验证路径见[常见任务配方](docs/development/task-recipes.md)。

## 开发环境

- 推荐 Node 24.5+，使用 `pnpm`，在仓库根目录安装依赖：`pnpm install`。
- 本地启动与登录见[本地启动](docs/getting-started/local-development.md)。
- 应用通过 `pnpm app --app <id> <command>` 显式选择（当前为 `starter`、`example`、`fieldnotes`），根目录兼容脚本默认选择 `starter`。

## 修改流程

1. 先确认改动属于哪个拥有者：业务规则在 `packages/saas-server/src/modules/<domain>/` 或应用 `server/`，操作契约在 `packages/saas-server/src/contracts/{public,admin,browser}/` 或应用 `contracts/`，产品配置在 `apps/<id>/config/`。拥有者表见[常见任务配方](docs/development/task-recipes.md#先找拥有者)。
2. 契约变化后运行 `pnpm app --app <id> generate`，不要手改 `apps/<id>/generated/` 与 `apps/<id>/clients/`。
3. 数据库结构变化用 `pnpm app --app <id> db:generate [MIGRATION_NAME]` 生成迁移，并检查完整 SQL 与快照，避免意外表重建。
4. 用户可见文案进入所有 locale catalog，不要只改单一语言。

## 验证

日常改动按任务范围验证，不默认运行全仓检查：

```sh
pnpm check:changed --file <path> --file <test-path>
pnpm test:unit <test-path>
```

文档改动运行 `pnpm run docs:check`。路由、构建配置或发布相关改动由集成负责人运行完整矩阵（`lint`、`typecheck`、`test:unit`、`check:vinext`、`build` 等），范围见 [AGENTS.md](AGENTS.md#check-scope-and-ownership)。

测试需要在改名、换域名、换品牌、换资源名和开关变化的派生项目中通过：从常量、配置或响应结构推导预期值，不要依赖模板固定文案或 URL；功能开关关闭时跳过相关用例并覆盖关闭后的回退。

## 提交

- 保持提交聚焦；一个提交只包含一个迁移，除非维护者明确允许更多。
- 不要提交 `.env`、凭据、真实账号 ID 或密钥。
- 提交信息说明改动目的与验证结果。
- 安全问题的报告方式见 [SECURITY.md](SECURITY.md)。
