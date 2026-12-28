# 验证与发布工作流

[deploy.yml](deploy.yml) 在 PR 和 main push 执行产品验收。生产候选按所选 App 单独生成、封存和本地验证；只有显式 main 发布会读取远端迁移状态和部署。[native-analysis.yml](native-analysis.yml) 仍按[已确认的验收拆分](../../docs/development/application-composition/migration-plan.md#已确认的验收拆分2026-11-12)独立接收工具结果。

| 触发方式 | 本次运行 |
| --- | --- |
| PR | 按 `ci-matrix.mjs` 自动发现的全部应用执行产品验收；若仅修改显式文档白名单文件，走 `docs-only` 快速通道仅跑 `docs-checks`（`docs:check`、`check:structure`、`check:governance`）并由 `ci-required` 汇聚放行。同仓非文档 PR 默认用 Starter；生产计划就绪时，同一 run 继续 build/runtime 验收固定产物。fork PR 不进入生产候选链。均不部署。 |
| main push | 全部已发现应用的完整产品验收，不自动部署。 |
| 手动，`publish=false`、`test_release=false` | 在所选分支对所选 App 执行完整验收及生产候选 build/runtime，不部署。 |
| 手动，`publish=false`、`test_release=true` | 只做较窄的诊断及候选 build/runtime。它不能替代完整产品验收，也不部署。 |
| 手动，`publish=true`、`test_release=false` | 仅 main；完整验收成功后生成并本地运行封存候选，按现有迁移准入部署同一产物。 |

| 作业 | 输入与责任 |
| --- | --- |
| docs-checks | 所有 PR/push 均执行的文档链接（`docs:check`）、仓库结构（`check:structure`）与治理规则（`check:governance`）检查 |
| static-checks | 由 `discoverApplications()` 自动发现的所有应用的 typecheck、Vinext、unit、商业目录校验、生成 Actions/browser/API 一致性与 SDK/CLI 构建消费；Starter 另保留 lint 与原生 Node 回归 |
| storybook-tests | Starter 的全部共享/产品 stories、宿主回归、React 运行时浏览器、setup 向导、离线工作台与静态交付 |
| integration-tests | Starter 原有完整 D1/KV/Queue 分片；其余已发现应用的 consumer 集成及资源隔离配置 |
| e2e-tests | Starter 使用 Vitest 原生两分片，其余已发现应用各用一分片，各 runner 独立准备本地 production Worker/D1；独立 Vite 验收及 Starter 营销开启场景仅在各应用首分片执行 |
| ci-required | 无矩阵汇聚门禁作业，统一校验 `release-target`、`docs-checks` 以及非 `docs-only` 时的全部重型作业成功，供分支保护设为唯一 Required Status Check |
| release-target / release-build / candidate-runtime / deployment-environment / publish | 选择并验证应用声明、生成固定 production artifact、用该候选的 native Wrangler 输出在隔离本地 D1 上验证启动和拒权，再消费对应 Wrangler/D1/变量/secret 前缀、应用并发锁、迁移与 purge；缺生产声明和配置的应用不能进入生产候选或部署 |

应用目标由原生 launcher 显式传递；产品 artifact 名称和 `.build/.cache` 路径按应用隔离。Example 不选中的 Starter 特性不会进入 example consumer 套件，Starter 原有门控保持完整。设计工作台本身的离线产物仍由工具拥有。

浏览器分片保留完整文件发现、原有断言和每片 1200 秒监督期限；所有分片都必须成功，发布才可继续。verbose 与 GitHub Actions reporter 同时记录逐项结果，避免整体终止时只剩进度点而无场景定位。预览及尺寸报告名称包含应用和分片，独立 runner 不共享 D1、端口或可写输出；它们不作为正式发布候选。

正式发布会跳过 `test-release-build`。候选运行和部署作业显式要求全部直接前置成功，避免未选分支的跳过状态传播；失败、取消或未完成的候选均不部署。`deployment-environment` 用只读 GitHub API 核定已存在的 `<app>-production` 按自定义规则仅允许 main 分支。不匹配、未配置或 API 无法读取都会阻止 publish 作业，避免 GitHub 在绑定时隐式建空环境。Starter 使用 `starter-production` 和原 `CLOUDFLARE_API_TOKEN`；只有 publish 作业使用部署 token。

独立分析工作流在 PR、main push 和显式手动调用时运行。`analysis-tool` 从 `tools/lint/fallow/upstream.json` 的固定来源、补丁及锁定工具链构建并保留 `analysis-toolchain`；`repository-audit` 下载同一产物，按 head/main 的真实 solution programs 运行原严格审计并留存 `repository-program-audit`。工具失败或无 verdict 保持原结果，未通过独立验收时不会被文档拆分改成 PASS。仓库分支保护若另有必需检查配置，需按当前产品/工具接收责任核对；工作流文件本身不修改远端保护规则。

生产 E2E 显式设置 `FEATURE_PROMOTION_ADMISSIONS_ENABLED=false` 和 `ANALYZE_BUNDLE=1`，保留原有营销关闭场景及构建尺寸归因。独立 Vite 验收使用 harness 的临时本地环境，显式关闭营销准入并将 `ANALYZE_BUNDLE` 置空；营销开启旅程仍单独运行。E2E 产物只用于预览和证据，不直接发布，因为它编译的是本地 origin。release-build 在检查通过后以生产公开 origin 清理并重新构建，再上传候选；candidate-runtime 下载同一候选，先复核摘要，再用它自己的 `server/wrangler.json`、隔离 D1/seed/persist-to 和临时本地 origin 运行；`APP_TEST_MODE` 保持 `false`，仅替换本地 secret/origin/bindings，并检查匿名私有操作返回 401、foreign Origin 返回 403。publish 不重构建。

作业通过[共享 setup Action](../actions/setup/README.md)安装依赖。SDK/CLI、设计文档、预览构建和正式候选分别留存；发布只下载 `vinext-release-<app>`，复核其候选摘要后使用应用自己的生成 Wrangler 指针，不更改远端资源身份。

修改秘密和资源接线先读[生产准备](../../docs/getting-started/production.md)，范围与预算见[检查入口](../../scripts/checks/README.md)和[测试说明](../../docs/development/testing.md)。工作流源码存在不代表远端作业已运行。
