# Logo 与视觉识别设计方法

面向设计 Logo、字标、徽章、角色标识与相关工具的 Agent，连接品牌问题、灵感、形式工艺、用户反馈和交付。它支持丰富的题材与媒介；不从“科技产品”等行业标签自动推导审美。

Agent 从 [AGENTS.md](AGENTS.md) 按当前任务选择方法。理解体系依据、概念模型、覆盖与歧义控制，先看中文[整体设计方案](.sketches/method-design.md)；理解人机协作如何转化为工作流与界面，看[协作与工作台方案](.sketches/collaboration-design.md)。当前交付是方法与工具架构；工作台、模型适配器和外部参考图库尚未实现。

| 文件 | 负责内容 |
| --- | --- |
| [foundations.md](foundations.md) | 标识意义、视觉原理、工艺与识别家族 |
| [workflow.md](workflow.md) | 简报、发散、收敛、回退与完成边界 |
| [research-and-inspiration.md](research-and-inspiration.md) | 参考角色、意象提炼、形态组合与灵感研究 |
| [style-atlas.md](style-atlas.md) | 风格、动物、刻字、金属、字形等制作方向 |
| [style-vocabulary.yaml](style-vocabulary.yaml) | 面向未来图库和工具的双语分面词表 |
| [construction.md](construction.md) | 几何、按观看效果微调形状、字形、动物、材质与拼接 |
| [conversation-and-guidance.md](conversation-and-guidance.md) | 分阶段沟通、意图抽象、不满意诊断与下一轮设计计划 |
| [feedback-vocabulary.yaml](feedback-vocabulary.yaml) | 专业且易懂的反馈选项，区分反应、保留特征和修改意图 |
| [presentation-and-feedback.md](presentation-and-feedback.md) | 选择合适面板、公平比较、尺寸展示与反馈解释 |
| [collaboration-and-workbench.md](collaboration-and-workbench.md) | 从协作任务推导交互、工作区、状态与接续，避免把资料平铺为界面 |
| [evaluation-and-delivery.md](evaluation-and-delivery.md) | 有限范围的覆盖、工艺检查、交付与方法评估 |
| [records.md](records.md) | 方向、参考、候选、源版本、变体、反馈与证据的语义契约 |
| [tooling-architecture.md](tooling-architecture.md) | 渲染器、工作台、参考库与模型适配器的边界和建设顺序 |
| [sources.md](sources.md) | 实际读取的来源、采用范围与有效性限制 |
| [.sketches/](.sketches/method-design.md) | 中文总体方案、协作专题与模型推演 |

生产品牌源与导出仍由 [logo.ts](../../../../src/constants/logo.ts) 和 [logo-assets.ts](../../../../tools/logo-assets.ts) 拥有；本目录不替代它们。可复用工具与待建能力由工具架构说明，当前建设与验证记录在[任务](../../../../.controller/logo-methodology/task.md)。

研究专业方法或外部 Skill 时，看[已有知识地图](.sketches/known-methods.md)、[研究综合与采用决定](.sketches/research-synthesis.md)和 [skills.sh 方法报告](.sketches/skill-research/report.md)。几何辅助构形、专业编辑器和字形／三维操作看[工具使用专项](.sketches/tool-research/report.md)。下载副本是本地研究材料，日常设计不依赖它们作为运行技能。

寻找方便 Agent 操作的开源设计软件，或用代码搭建画布与编辑界面，先看中文[工具与 SDK 比较](.sketches/agent-friendly-tools.md)，区分 OpenPencil／Penpot 等现成软件与画布、绘图代码库。
