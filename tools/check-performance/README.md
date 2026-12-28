# 检查与构建性能观测

使用已有编译器诊断、TypeScript 原生调用轨迹和 Vite 构建钩子定位成本。不采集应用请求、环境变量值或模块源码正文；深度报告保存在 Git 忽略的 `tmp/check-performance/`。普通 lint、typecheck、build 默认输出各串行步骤的开始、退出码和耗时，见[检查入口](../../scripts/checks/README.md)；调用轨迹和模块图仍按需开启。

## 选择入口

| 要回答的问题 | 命令 | 结果 |
| --- | --- | --- |
| 正式 typecheck 时间花在哪个阶段？缓存有没有跳过解析？ | `pnpm run profile:typecheck` | 原 `typecheck` 门控、原缓存和失败语义；保存完整双流日志与命令/版本/负载/结果 |
| 冷检查是否仍做了不必要的工作？ | `pnpm run profile:typecheck --force` | 同一原生门控强制重查；不清除依赖或其他 Agent 的缓存 |
| 哪个源码表达式或类型关系最慢？ | `pnpm run profile:typecheck --trace` | 已安装的官方 TypeScript 生成原生 `trace/` 和摘要；独立缓存，不是 tsrs 门控验收 |
| 仅检查一个独立类型 fixture？ | `pnpm run profile:typecheck --trace --project <TSCONFIG>` | 替换配置文件路径；仍执行 i18n 前置，覆盖范围由该配置决定 |
| 构建哪一阶段、哪条引入链膨胀？ | `pnpm build --profile` | 原生 Vite CPU profile，加每轮环境的阶段事件、模块图和产物模块清单 |
| 某个依赖究竟从哪里进来？ | `node tools/check-performance/imports.mjs <MODULE_GRAPH> <MODULE_ID>` | 输出到入口的最短已记录路径，逐边标记static/dynamic；ID片段须唯一 |
| 读取已超时/中断的 TypeScript 轨迹？ | `node tools/check-performance/typescript-trace.mjs <TRACE_JSON>` | stdout 输出 JSON；不启动编译器，支持缺少闭括号或最后一行被截断 |

`profile:typecheck --help` 列出参数。profile 命令总预算120秒，继续使用[现有监督、独占和回收](../../scripts/checks/README.md)；超时仍失败，不删除锁或自动重复。普通 typecheck 保持原300秒预算。没有新增依赖、常驻采样器或配置变量。

## 读取 Lint 结果

普通 `pnpm lint` 输出每个前置检查和 Oxlint 的开始、退出码与毫秒耗时。需要区分规则成本时，单独运行原 typed Oxlint 阶段：

```sh
OXLINT_TSGOLINT_PATH="$(pnpm exec tsrslint-path)" pnpm exec node scripts/checks/run.mjs 180 node tools/lint/governance/diagnostics.mjs oxlint --type-aware --debug timings --format default --threads 2
```

末尾可追加文件路径，缩小诊断输出；项目级导出检查仍读取完整项目。显式 `--format default` 保留原生 timing table，默认 Agent formatter 不显示该表。规则耗时是累计调用成本，不能相加当成墙钟，也不等同于 CPU 独占时间。该命令只执行 Oxlint，不替代整条 lint 门控；失败和超时仍保留非零退出码。

原生 Node `--cpu-prof` 可进一步区分工具 JavaScript、GC 和同步 API 管道等待；它不覆盖独立类型服务的调用栈。TypeScript 的公开 `getTimingInfo()` 在启用原生 `collectTiming` 时区分服务端处理、跨进程请求次数、传输字节与估算 transport overhead。后者包含调度等待，不应全部解释为序列化成本。

在上述命令前增加原生 `TS_API_TIMING_DIR=tmp/check-performance/lint-api`，项目导出规则会在该目录写入 `unused-exports-*.json`：分别记录配置/文件发现、program建立、AST获取、静态模块解析、使用图分析，以及原生API请求计数、字节和服务端时间。只在实际建立分析时记录，cache命中不会重复。写报告和查询统计不计入五个阶段；普通检查不写报告。

## 读取类型结果

每次生成独立的 `typecheck-*/`：

- `result.json` 记录实际命令、编译器版本、缓存模式、主机负载、步骤耗时和退出码；`compiler.log` 保留完整诊断。中断时可能只留下 `running`，不能当成成功；以外层监督退出码为准。
- 原生 `--extendedDiagnostics` 区分配置发现、解析/解析依赖、类型检查、缓存读写和实例化计数。`Files: 0` 表示没有重新加载程序；缓存状态扫描仍有成本。
- 官方轨迹的 `trace-summary.json` 分开列出慢文件、慢表达式、类型关系和未结束调用。表达式有原生源码位置 `pos/end`；源码仍存在时按当前文件加行号，读取历史轨迹须使用原源码快照，否则行号可能偏移。类型关系保留原生type ID，可在同轮 `trace/types*.json`（正常结束时产生）追到类型声明。
- `activeChecks.lowerBoundMs` 仅表示从调用开始到最后一个已记录事件的时间下界；不是中断时刻的精确耗时。`closed: false`、`truncatedTail` 和 `unmatchedEnds` 保留轨迹完整性信息；中间坏行会报错，不悄悄跳过。

当前安装的 tsrs 不支持 `--generateTrace`，只会输出警告并返回0；已验证 `TSRS_FILE_TIMES=1` 也未产生文件级数据，不能承诺其能力。深度轨迹显式使用官方编译器，只用于定位；两个编译器的总时长、类型数和顺序不可直接等同。native缓存模式也不可与强制冷跑混作对照。

摘要时间是同一线程调用的**包含子调用时间**，不同线程可能重叠，不能累加成总耗时。一个文件被多个checker检查不自动等于重复设计；确认同版本、同配置和真实调用语义后再归因。

## 读取构建结果

`tmp/check-performance/build/events-<PID>.jsonl` 逐阶段落盘，崩溃前已写事件仍可读。每个实例、环境和构建轮次有独立标识，RSC/SSR多轮扫描不会互相覆盖：

| 事件 | 说明 |
| --- | --- |
| `config-resolved` | 配置完成；记录mode/root/Node版本 |
| `graph-start` → `graph-end` | 扫描、加载和转换模块图的区间；附模块数与图路径，失败也保留当时图 |
| `render-start` → `generate-end` | 渲染和生成产物的区间；附chunk清单路径 |
| `write-end` / `build-close` | 写盘后的区间边界与该轮是否失败；不是整个应用构建成功的证明 |
| `snapshot-written` | 观测文件已写出，`writeMs` 单列异步 I/O 等待；`build-close` 会等本轮观测写完，失败则报错 |

模块图保留 `imports/importers` 与动态引入边，追查“谁带进了依赖”；chunk清单记录实际模块和未压缩字节，区分被扫描与被输出。静态和动态边不混算，RSC/SSR/client之间的重叠通常是原生构建语义，不能见到同名模块就删掉一轮。

阶段事件还记录**整个构建进程**累计CPU、RSS/最大RSS及主机负载/可用内存；并行构建时不是某模块的独占资源。钩子没有逐模块CPU计时能力，具体插件调用看同轮原生 `.cpuprofile`。原生CPU profile也不覆盖所有Rust线程的调用栈。不包装transform或resolve钩子、不读取模块正文、不压缩每个chunk；图和清单采集/序列化的 `observerMs` 与异步写盘的 `writeMs` 分开，写盘可与后续构建重叠。阶段事件及时落盘；快照在对应 `snapshot-written` 后可读。仍应承认观测本身的影响。

比较时固定源码、Node/依赖、功能开关、mode和缓存冷热；记录主机争用。先依据一条图边或调用位置提出可证伪的改动，再验证行为和对照成本。报告用于定位，不能替代正式门控或凭一次墙钟差宣布提速。
