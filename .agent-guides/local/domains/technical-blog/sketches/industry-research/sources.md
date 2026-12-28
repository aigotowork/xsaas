---
schema: document
status: draft
description: 官方 CLI 的实际检索、来源版本、许可、文本获取与阅读边界
---

# 来源、获取和阅读账目

检索与核读日期为 **2026-11-04**。搜索回答“目录里有哪些候选”，静态阅读回答“文件写了什么方法”，均不能证明制作工具跑通或读者学得更好。分析的入口是[方法拆解](method-analysis.md)与[组合建议](integration.md)。

## 官方 CLI 与隔离方式

实际使用 npm 包 `skills` **1.7.6**；其 package 元数据指向 `vercel-labs/skills`，见[CLI 包信息](discovery/cli-package.json)、[版本回执](discovery/skills-version.txt)和[帮助](discovery/skills-help-pinned.txt)。首次实际运行 `npx --yes skills --help`，随后固定为 `npx --yes skills@1.7.6`。`--yes` 是包运行器选项，不是授权执行候选脚本。

帮助没有提供任意研究目标目录的安装参数。选择 **`add --list` 只发现，不安装 Skill**；精选文本另外按固定 commit 从 `raw.githubusercontent.com` 下载到本目录的 `sources/`。这避免在主项目或用户技能目录注册来源。CLI 的临时 clone 只用于列举，其内容未作为整个仓库留存。

工作目录是本目录的 `discovery/`。包下载设置 `npm_config_ignore_scripts=true`；后续用研究目录内独立的 `npm_config_cache=../.cli-cache`，通过 `proxy` 访问 GitHub。成功的仓库列举还把 `TMPDIR` 指向研究目录内临时目录。交付时清除了独立 npm 缓存、临时 clone 和未留存的全文，没有保存依赖树或媒体。

实际命令形式如下；这是研究回执的说明，不是候选技能的执行流程：

```sh
npm_config_ignore_scripts=true npx --yes skills --help
npm_config_cache=../.cli-cache npm_config_ignore_scripts=true npx --yes skills@1.7.6 find 'explorable explanations'
CI=1 TERM=dumb FORCE_COLOR=0 TMPDIR=<研究临时目录> npm_config_cache=../.cli-cache npm_config_ignore_scripts=true proxy npx --yes skills@1.7.6 add gmchande/explorable-skills --list
proxy git ls-remote https://github.com/gmchande/explorable-skills.git HEAD
proxy curl -fLsS --max-time 25 https://raw.githubusercontent.com/gmchande/explorable-skills/0d677335f2241c95b243d4dcbf4508c8c087fde9/skills/explorable/SKILL.md
```

## 搜索覆盖与筛选

初轮九组、补充八组，共 **17 组不同查询**，以下均有成功的真实 CLI 回执。“返回项数”仅指此次输出，100 项不能解释为完整候选总数。没有用安装量评定效果，也没有把同一上游的转发仓库当独立方法。按六个方向的覆盖、取舍和空白见[主题覆盖](topic-coverage.md)。

| 表达问题与实际查询 | 返回项数 | 进入核读的来源与理由 | 回执 |
| --- | ---: | --- | --- |
| `explorable explanations` | 11 | `gmchande/explorable-skills` 的结构转交互；Geist 的练习反馈循环 | [成功重试](discovery/retry-find-explorable-explanations.txt) |
| `interactive tutorial` | 100 | Geist 同时命中，用于比较探索与课程工作台的不同假设 | [搜索](discovery/find-interactive-tutorial.txt) |
| `data visualization` | 100 | Anthropic 的关系到编码选择，与交互叙事分开考察 | [搜索](discovery/find-data-visualization.txt) |
| `instructional design` | 66 | `master-instructional-design` 有目标、评估和开发交接的具体材料；低安装量不构成排除理由 | [搜索](discovery/find-instructional-design.txt) |
| `storyboard` | 100 | 初轮有产品情境板和影视分镜等混合结果；在制作仓库的 CLI 列举中进一步选择真正的镜头预演方法 | [搜索](discovery/find-storyboard.txt) |
| `product demo` | 100 | `calesthio/generative-media-skills` 的任务到演示、证据到镜头设计；不因大量视频生成转发项而全量下载 | [搜索](discovery/find-product-demo.txt) |
| `remotion` | 100 | 官方 `remotion-dev/skills`，用于确认制作执行层的职责 | [成功重试](discovery/retry-find-remotion.txt) |
| `technical writing` | 100 | `riekelt/technical-writer` 有单独的真实性与风格材料，可比较证据机制和文风约束 | [成功重试](discovery/retry-find-technical-writing.txt) |
| `manim` | 100 | `manim-composer` 明确区分镜头规划与引擎实现，比再选一个生成服务更能补足方法差异 | [搜索](discovery/find-manim.txt) |

补充检索复用初轮来源，优先填补文档质量、自然中文、视觉素材与实录制作，不重跑已有查询：

| 实际补充查询 | 返回项数 | 取舍与深入范围 | 回执 |
| --- | ---: | --- | --- |
| `documentation review` | 100 | 与已有技术写作核读对照；再以 Diataxis 具体查询补文档用途判断，没有把所有审阅器都下载 | [搜索](discovery/supplement-find-documentation-review.txt) |
| `plain language` | 100 | 用于比较自然编辑入口；精选 humanizer-zh 深读，没有把结果中的简明语言候选都算作已研究 | [搜索](discovery/supplement-find-plain-language.txt) |
| `humanizer` | 100 | 选择有语义保持、反例和中文边界的 `op7418/humanizer-zh`，不按名称推定有效 | [搜索](discovery/supplement-find-humanizer.txt) |
| `Chinese writing` | 100 | 与 humanizer 查询交叉检查，复用同一来源，避免将多个转发项算作独立编辑方法 | [搜索](discovery/supplement-find-chinese-writing.txt) |
| `art direction` | 100 | 在已列举的制作仓库中深读 `visual-style-direction`，考察视觉目标、系列一致性和参考分析 | [搜索](discovery/supplement-find-art-direction.txt) |
| `screen recording` | 100 | 深读同仓库的 `screen-demo-production`，补实录分类、状态复位、就绪判断与观看停留 | [搜索](discovery/supplement-find-screen-recording.txt) |
| `image editing` | 88 | 深读同仓库的 `still-image-retouching-finishing`，与从零生成、美术指导分工 | [搜索](discovery/supplement-find-image-editing.txt) |
| `Diataxis` | 100 | 精选 `rlespinasse/agent-skills` 的 compass 与 quality，作为框架的 Skill 解释核读 | [搜索](discovery/supplement-find-diataxis.txt) |

没有继续扩搜每一种理论。当前候选足以比较表达选择、学习反馈、视觉编码、编辑、预演、制作和证据审查；目录结果偏向具体产物制作，不能据此断言不存在更通用的方法。Backward Design、Mayer、Toulmin 等仍按[已有清单](known-methods.md)和[既有核对范围](../methods-and-references.md)理解，本轮没有补做这些原著的实证复现或全文核读。

## 留存的六组原文

下表的目录名只是本地简称；仓库 URL 才是上游身份。所有原文保持取得时的字节内容与路径，不做翻译或修订。每个文件的远端 URL、完整 revision、本地路径、字节数和阅读范围在[下载清单](discovery/downloads.json)，十个来源的 `ls-remote HEAD` 核对结果在[版本回执](discovery/source-revisions.json)。CLI 列举没有固定 revision，因此以随后核读并下载的 commit 界定本报告；不宣称列表展示本身也是固定版本。

| 上游与核读 revision | 完整入口和必要支持材料 | 许可与处理 | CLI 列举 |
| --- | --- | --- | --- |
| [gmchande/explorable-skills](https://github.com/gmchande/explorable-skills/tree/0d677335f2241c95b243d4dcbf4508c8c087fde9)，`0d677335f2241c95b243d4dcbf4508c8c087fde9`；技能自报 0.2.0 | [explorable/SKILL.md](sources/explorable/skills/explorable/SKILL.md)，同目录完整 `primitives.md`、`writing.md`、`aesthetics.md` | [MIT，Gaurav Chande](sources/explorable/LICENSE.txt)，原样保留 | [1 项](discovery/proxy-list-gmchande-explorable-skills.txt) |
| [anthropics/knowledge-work-plugins](https://github.com/anthropics/knowledge-work-plugins/tree/d900840716eb262e1feb17c6f4406c9ce0e06bcf)，`d900840716eb262e1feb17c6f4406c9ce0e06bcf`；入口未列技能版本 | [data/skills/data-visualization/SKILL.md](sources/visualization/data/skills/data-visualization/SKILL.md)，完整读取其中的选择表、Python 示例和可访问性部分；该入口没有本地附属参考文件链接 | [仓库根 Apache-2.0](sources/visualization/LICENSE)，原样保留；仅复制所选文本 | [218 项](discovery/proxy-list-anthropics-knowledge-work-plugins.txt) |
| [calesthio/generative-media-skills](https://github.com/calesthio/generative-media-skills/tree/8c85352d5d75d4dcbe58480bd138e37b9742bab1)，`8c85352d5d75d4dcbe58480bd138e37b9742bab1`；五个入口未列技能版本 | 完整 [saas-product-demo-production](sources/demo-production/skills/production/content-formats/saas-product-demo-production/SKILL.md)、[storyboard-previsualization](sources/demo-production/skills/production/creative-direction/storyboard-previsualization/SKILL.md) 及各自 `EVAL.md`；补充完整 [screen-demo-production](sources/demo-production/skills/production/content-formats/screen-demo-production/SKILL.md)、[visual-style-direction](sources/demo-production/skills/production/creative-direction/visual-style-direction/SKILL.md)、[still-image-retouching-finishing](sources/demo-production/skills/production/post-production/still-image-retouching-finishing/SKILL.md) | [MIT，项目贡献者](sources/demo-production/LICENSE)，原样保留；补充沿用相同固定 commit | [151 项，含五个所选技能](discovery/proxy-list-calesthio-generative-media-skills.txt) |
| [adithya-s-k/manim_skill](https://github.com/adithya-s-k/manim_skill/tree/cef045011722d285692e3381d12d4d637da56e18)，`cef045011722d285692e3381d12d4d637da56e18`；入口未列技能版本 | [manim-composer/SKILL.md](sources/manim-composer/skills/manim-composer/SKILL.md)，完整 `references/{narrative-patterns,visual-techniques,scene-examples}.md` 和 `templates/scenes-template.md` | [MIT，Adithya S Kolavi](sources/manim-composer/LICENSE)，原样保留；没有复制 ManimCE/GL 实现库 | [3 项](discovery/proxy-list-adithya-s-k-manim_skill.txt) |
| [riekelt/technical-writer](https://github.com/riekelt/technical-writer/tree/85e53729dd959a2795d593d6769068e342cf3486)，`85e53729dd959a2795d593d6769068e342cf3486`；入口未列技能版本 | [technical-writing/SKILL.md](sources/technical-writing/plugins/technical-writer/skills/technical-writing/SKILL.md)，完整 `references/{truth,style}.md`，及完整 [reviewing-technical-prose/SKILL.md](sources/technical-writing/plugins/technical-writer/skills/reviewing-technical-prose/SKILL.md) | [MIT，riekelt](sources/technical-writing/LICENSE)，原样保留 | [11 项](discovery/proxy-list-riekelt-technical-writer.txt) |
| [op7418/humanizer-zh](https://github.com/op7418/humanizer-zh/tree/f4518a8eab97b8bfebc66a89d34320a89bef6930)，`f4518a8eab97b8bfebc66a89d34320a89bef6930`；metadata revision 为 `2026-09-23` | 完整 [SKILL.md](sources/humanizer-zh/SKILL.md)，包括 31 种上下文诊断、保持原文的反例和语义复核；没有把其他版本的规则代入本次快照 | [MIT，2026 歸藏](sources/humanizer-zh/LICENSE)，原样保留 | [1 项](discovery/proxy-list-op7418-humanizer-zh.txt) |

合计留存 **28 个文件、323,756 字节**，其中 **11 份完整 SKILL.md**，每组包含原始许可。连同下面仅留链接的四份入口，十个仓库共完整静态阅读 **15 份 SKILL.md**。这些是精选研究快照，并非可直接运行的完整技能包。未复制的同仓库技能、工具文档与外部文献仍应从固定上游入口查阅；本地不人为补造空文件，也不把它们都算作已读。

## 已完整读入口、但只留链接和分析的来源

以下四个来源在临时目录中静态读取后删除全文；分析引用原始路径，不提供翻译版或改编模板。

| 来源、版本与入口 | 实际阅读 | 不留存／不直接采用的理由 |
| --- | --- | --- |
| Norman Arosemena：[master-instructional-design 3.0.0](https://github.com/narosemena/master-instructional-design/blob/38d2c522260bd3a050ee0f10ea0ffb2e5c1b9e2c/master-instructional-design/SKILL.md)，commit `38d2c522260bd3a050ee0f10ea0ffb2e5c1b9e2c` | 完整入口；完整 `references/evaluation-planning.md`、`references/designer-developer-handover.md`；[CLI 识别 1 项](discovery/proxy-list-narosemena-master-instructional-design.txt) | [CC BY-NC-ND 4.0](https://github.com/narosemena/master-instructional-design/blob/38d2c522260bd3a050ee0f10ea0ffb2e5c1b9e2c/LICENSE)，原文明确限制商业用途和改编传播。本项目只做方法批评与来源转述，不复制其课程模板、路由引擎或工作流文本；通用教学思想沿已有知识的原方法入口研究 |
| Vercel Labs：[geist-learning-lab](https://github.com/vercel-labs/skill-geist-learning-labs/blob/5fb4ff07b6dd79bb19076beb67bdda6edffc6ffc/skills/geist-learning-lab/SKILL.md)，commit `5fb4ff07b6dd79bb19076beb67bdda6edffc6ffc` | 完整入口和完整 `references/pedagogical-framework.md`；[CLI 识别 1 项](discovery/proxy-list-vercel-labs-skill-geist-learning-labs.txt) | 所核对仓库文件树与入口未找到许可声明，不据品牌推定可再分发。另取得过 `references/explorable-explanations.md`，未完整核读，不作为结论依据，也未留存。可讨论学习循环思想，不复制组件代码 |
| Remotion：[remotion-best-practices 4.0.540](https://github.com/remotion-dev/skills/blob/c7cb2fdcacd134fb2ccb9b7a44f9ffa44e467271/skills/remotion-best-practices/SKILL.md)，commit `c7cb2fdcacd134fb2ccb9b7a44f9ffa44e467271` | 完整入口；完整 `remotion-create/REFERENCE.md`、`remotion-markup/REFERENCE.md`，均位于入口目录下；读取根 `package.json` 核对同为 4.0.540；[CLI 识别 13 项](discovery/proxy-list-remotion-dev-skills.txt) | 所核对仓库树和包元数据未明确给出这组文本的再分发许可；根包指向 Remotion 主仓库。技能文本的许可与 Remotion 工具的使用许可必须分别核对，当前均不推定为 MIT。本轮只保留链接与制作层职责分析 |
| Romain Lespinasse：[diataxis](https://github.com/rlespinasse/agent-skills/blob/332878305326d0f4e8067307adf0aa68a35bf800/skills/diataxis/SKILL.md)，commit `332878305326d0f4e8067307adf0aa68a35bf800`；入口未列版本 | 完整入口、[references/compass.md](https://github.com/rlespinasse/agent-skills/blob/332878305326d0f4e8067307adf0aa68a35bf800/skills/diataxis/references/compass.md)、[references/quality.md](https://github.com/rlespinasse/agent-skills/blob/332878305326d0f4e8067307adf0aa68a35bf800/skills/diataxis/references/quality.md) 与根许可；[CLI 识别 8 项](discovery/proxy-list-rlespinasse-agent-skills.txt) | [仓库根 MIT，2025 Romain Lespinasse](https://github.com/rlespinasse/agent-skills/blob/332878305326d0f4e8067307adf0aa68a35bf800/LICENSE) 明确，但入口注明参考材料提取自 `diataxis.fr`，本轮未另核原框架文本的许可，不假设根许可覆盖这些第三方提取物；整组只留固定链接与方法分析。未读的分类参考与模板不列入结论 |

## 失败、修复与未验证范围

- 初轮 `explorable explanations`、`remotion`、`technical writing` 分别出现 npm 缓存模块缺失；原失败回执仍在相应 `find-*.txt`，三份 `retry-find-*` 是独立缓存下的成功重试。其余六组查询初轮成功。
- 首次八个 `add --list --json` 均被 CLI 拒绝，提示两旗不能组合，见例如[原始拒绝](discovery/list-gmchande-explorable-skills.txt)。改为帮助要求的 `--list` 后，直连 GitHub 克隆失败；八份 `retry-list-*` 保留其连接失败。使用 `proxy` 后初轮八份、补充两份 `proxy-list-*` 均退出 0。回执只去除 ANSI 控制序列和转轮动画，保留结果与错误文本。
- GitHub API 初次读取 Anthropic 全树发生连接中断，后续直连触发 403 速率限制；原始 license 直连也有超时/重置。通过 `proxy git ls-remote` 固定 revision，再用 `proxy curl` 读取精选原文与许可成功。没有把 API 失败当作仓库无内容。
- 曾猜测 Remotion 下的 `remotion-markup/animations.md`，返回 404；改读入口实际链接的 `remotion-markup/REFERENCE.md`。本报告不依赖不存在的文件。
- 所有留存技能与表列“完整”支持文件均做静态阅读；不执行候选命令、钩子、媒体生成、安装脚本、评测脚本或生产操作。`EVAL.md` 是作者的评分题与答案，不是已经运行的效果报告。上游标记核验日期的平台规格、论文、法律或无障碍说明未被本轮逐项复核。
- 本轮没有成品渲染、浏览器交互、用户试读、文章样本比较或教学效果验证；也不运行主应用的 build、lint、typecheck、测试矩阵或全仓审计。结论强度限于来源分析、方法兼容性判断和构造情境推演。
