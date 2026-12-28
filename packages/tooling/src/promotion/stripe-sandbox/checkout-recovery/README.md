# 原 Checkout 链接恢复夹具

为真实 Sandbox 创建结果丢失场景准备原生 Checkout，再让浏览器通过生产员工界面核验、恢复和重放同一命令。此夹具由隔离执行入口和 E2E case 消费。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | authority、原 Session、setup 与 cleanup 结果声明 |
| [authority.ts](authority.ts) 与对应测试 | 固定 setup 命令、签名 envelope 与权限校验 |
| [native.ts](native.ts) 与对应测试 | 调用原生 Checkout 并读取准备结果 |
| [loss.ts](loss.ts) 与对应测试 | 保留原 Session 归属并模拟创建结果丢失 |
| [cleanup.ts](cleanup.ts) 与对应测试 | 对已确认归属的原 Session 清理 |
| [overlay.ts](overlay.ts) | 本地 setup/read/cleanup 请求派发 |
| [integration/](integration/README.md) | bootstrap、隔离构建、真实员工旅程与回收 |

具体执行范围及“不付款”场景的证据限制见[执行入口](integration/README.md)；生产恢复行为由 Billing 与员工界面拥有。
