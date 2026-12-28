---
schema: document
description: VSCode 三层观察方法的使用入口、实际接入范围与验证边界
---

# 在 VSCode 场景中保留可解释的观察

从 [Agent 入口](AGENTS.md)进入。每个功能自己维护[使用场景与步骤预期](../../scenarios/feature-scenarios.md)，使用已有原生测试与观察工具。保存现场的价值，是让原窗口关闭后，读者仍能解释用户做了什么、结果是否符合意图、差异在哪里。

VSCode 的原生 editor、Webview 和 Host 各解释不同部分。把每个有意义节点的**语义布局、必要状态、实际渲染**连到动作、预期和独立效果，才能判断评论草稿属于哪个原文、是否 dirty、取消是否保留正文、保存究竟写了什么。一张成功画面不能证明目标正确或已经落盘。

| 要做的事 | 使用入口 |
| --- | --- |
| 维护功能价值、使用流程、步骤预期与覆盖 | [功能场景方法](../../scenarios/feature-scenarios.md)；使用功能已有设计/测试文档 |
| 选择 UI、宿主和实现边界 | [开发场景](scenarios.md) |
| 计划具体场景、检查三层和结果 | [验收与检查点](acceptance.md#plan-the-three-layers-at-checkpoints) |
| 选择 API、Workbench、Webview 或 OS 采集，并保存现有产物 | [工具与产物映射](tools.md#collect-and-map-checkpoint-artifacts) |
| 调用现有采集入口，把指定 run 导出为可离线阅读的 bundle | [正式 evidence 包 README](../../../../harness/method-tools/evidence/README.md)：`/code` 保存数据导出 API、输入及失败边界；新采集仍走应用 runner |
| 阅读历史、形成反馈、只复验受影响场景 | [留存与复验](acceptance.md#retain-checkpoints-and-follow-up-feedback) |

新的保存记录导出器接受消费侧场景/步骤/预期和显式原 run 身份，将选定原字节、摘要、来源及缺口导出为原 checkpoint schema 的自包含 bundle。它已通过不同历史场景的同入口复用验证；当前应用 runner 本身仍不自动导出这个格式。

新的真实采集仍由 [Editor runner README](../../../../apps/vscode/test/review-experience/README.md)拥有命令、Node/Code 选择、场景前置条件与清理。工具 README 给出与导出相接的具体调用和 driver 改编点；功能负责动作、等待、文档/消息身份、state 含义及独立效果。缺少版本、frame、图像或关联时明确标出，不能补写成已采集，也不能用固定菜单示例代替新功能验收。

保存产物可直接用于历史阅读；重建呈现或重跑场景需新的环境和结果身份。旧端口、窗口、命令及 state 不授权重新连接或重复写入。独立评论的落盘与 Markdown inline 的 buffer 修改/文件 Save 有不同含义，指南分别说明。

实际验证包括 4/4 导出器测试、两份真实历史 Code 场景和一份合成缺图场景的导出/校验/离线阅读；原字节摘要保持，浏览器与临时 profile 已清理。可直接打开的节点、命令和结果在[历史工具 README 的验证记录](../../../../.sketches/discussions/build-tui-understanding/experiments/vscode/README.md#实际验证与限制)。这是新的导出/reader 执行，没有启动新 Code、接通 live bridge 或证明新的业务 E2E。

[专项依据及走查](.sketches/method-basis.md#2026-09-30可复用导出与功能场景)记录从普通入口找到场景、工具和证据的静态检查；[历史 Task](../../../../.sketches/discussions/build-tui-understanding/.controller/tasks/vscode-reuse.md)拥有交付与验证结果。早期文档融入事实保留在同一依据记录的前节。
