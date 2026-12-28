---
schema: document
status: draft
description: 将产品视频采集、动效、生成、剪辑、声音与导出拆开比较，区分可见描述与待核验能力
---

# 产品演示到视频成片：应该比较哪些路线

初轮的主要问题是**在看到演示策划与分镜之后就收敛了**。这能帮助定义内容，但不能回答如何采集、编排、剪辑并交付视频。复查原有 CLI 回执已经能定位这些环节的候选，见[视频清单](video-candidates.md)。本页是研究问题和组合假设，不是已跑通的工具推荐。

## 先区分生产环节

```mermaid
flowchart TD
  A[受众目标与主张] --> B[脚本与镜头计划]
  B --> C[真实产品操作与采集]
  B --> D[界面演绎与模型动画]
  B --> E[生成图像与视频素材]
  C --> F[选择镜头与剪辑]
  D --> F
  E --> F
  F --> G[图文覆盖 转场与重点显露]
  G --> H[配音 声音与字幕同步]
  H --> I[预览 修订 渠道导出]
  I --> J[事实 可读性 节奏与交付检查]
  J -->|具体缺陷| F
```

这是我们的工作分解，不代表每个工具都实现所有节点。真实操作、界面演绎和生成画面可以混合使用，但分别允许什么结论要交代。成片不是只有一条路线：技术操作教学、功能发布和品牌宣传各有重点。

## 从旧回执已经可以确认什么

这里的确认仅指**CLI 返回的目录描述明确写到这些范围**，还没有读完整入口、核对示例或运行工具。原始证据是初轮的 [calesthio 列举](../discovery/proxy-list-calesthio-generative-media-skills.txt)和 [Remotion 列举](../discovery/proxy-list-remotion-dev-skills.txt)。

| 候选 | 目录描述明确涉及 | 下一步必须核对 |
| --- | --- | --- |
| `editing-montage` | 镜头选择、连续性、节奏、J/L cut、match cut、cutaway、转场、节拍同步、修订和交接 | 有具体决策方法/模板，还是只列术语？怎样将剪辑决定交给实际工具？ |
| `motion-graphics-direction` | 片头字幕、解释图形、产品 UI 覆盖、动态排版、数据标注与实现交接 | 动效是否连接信息重点、时间安排与制作参数？哪些可编辑、怎样预览？ |
| `ffmpeg-media-finishing` | 拼接/裁切、缩放、帧率、响度、字幕烧录/外挂、GIF、多版本导出，以及转码和流复制的选择 | 哪些只是文件处理，哪些能承担剪辑？命令是否适配实际素材、音画时长和目标格式？ |
| `audio-mixing-mastering` | 对话、音乐、环境声、音效、响度、峰值、可懂度、分轨与交付检查 | 是否有声画协作与混音方法？具体数值依赖什么标准、平台和用途？ |
| `captions-media-accessibility` | 字幕、SDH、转写、口述影像、字幕可读性及交付 | 是否处理时间对齐、信息等价、小屏排版与格式？不能据此推定合规 |
| `remotion-create` / `remotion-studio` / `remotion-render` | 描述分别为创建、预览、导出 Remotion 视频 | 三个入口和相关支持文件如何协作？提供怎样的工程、资产和渲染配置？ |

这说明目录中并不只有“产品演示策划”。上表大部分仍来自同一制作仓库，因此还要比较[清单里的其他来源](video-candidates.md)，避免把一种作者的观念当行业共识。

## 需要横向比较的六种组合

| 组合假设 | 更适合回答的问题 | 要对照的候选 | 在采用前要得到的证据 |
| --- | --- | --- | --- |
| **真实操作采集＋重点剪辑** | 这个功能怎样使用，操作后实际出现什么？ | browser-video-recording、playwright-recording、screen-recording 系列、DaVinci 录屏剪辑 | 稳定初态、业务结果、实际录制文件、光标/放大、剪辑决定与成片；浏览器 trace 不自动等于视频 |
| **录制素材＋代码动效＋旁白字幕** | 怎样把真实产品展示做得清楚、完整并有制作感？ | Remotion 各入口、claude-code-video-toolkit、elevenlabs-remotion、remotion-product-demo | 素材导入、可编辑时间线、标注/转场、声音字幕对齐、预览和最终导出之间的完整连接 |
| **可编排界面演绎或网页动画** | 怎样制作可控、可复现的界面展示与销售演示？ | Hyperframes 相关、synthetic-screen-recording、ui-recording-timeline、json-render/remotion | UI 来源与实际产品一致性、可编排范围、执行/渲染方式；转换器与完整创作工具分别承担什么 |
| **导演规划＋生成素材＋剪辑合成** | 怎样制作发布短片、概念宣传或需要现实中没有的画面？ | seedance-saas-launch、storyboard-to-video、AI video generation、生成模型入口 | 视觉连续性、可修订性、生成失败处理、费用与账号依赖；生成画面不能充当真实产品性能证据 |
| **模型解释＋动画场景＋旁白** | 怎样让架构、状态、算法或机制随时间显露？ | Manim 成片方案、diagram-animation、explainer-video、motion-graphics | 模型到场景的映射、表示转换、停留、解释与成片同步；有规划不等于已有引擎实现 |
| **已有长素材＋选段重组＋多版本交付** | 怎样从操作录制或完整演示制作短片、循环和渠道版本？ | video-editing 三个来源、beat-sync-editing、editing-montage、ffmpeg-media-finishing | 选段依据、事实连续性、剪切与声音同步、画幅重构、字幕和目标尺寸预览；不能将转码等同于剪辑创作 |

这些路线可以组合。比较时至少看输入、制作决定、中间工程、预览修订、导出和依赖；只有“支持生成视频”的服务说明不足以回答整条链。反过来，有具体接口与工具编排的 Skill 也值得研究，不因它不是宏观理论而排除。

## 其他主题也需要同样的筛选深度

扩大采集不能只看名称。例如，初轮 Anthropic 仓库的 `content-strategy` 目录描述实际是读取 PayPal/QuickBooks 销售数据，产出 30 天促销内容 brief；它不能直接承担技术博客的知识主线设计。`accessibility-review` 描述则是页面/设计的 WCAG 2.1 AA 检查，不能替代字幕、声音和视频的完整审查。两者都可保留在候选地图，但应降低本轮深入优先级。

名称和目录描述负责发现，完整源文负责理解方法，实际作品才能验证制作能力；三层证据不能混算。当前网络限制与待继续的搜索见[获取状态与下一步](access-and-next-steps.md)。
