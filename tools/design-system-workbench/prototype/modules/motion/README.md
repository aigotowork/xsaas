# 动效实验样本

由基础画布中的 MotionLab 消费生产 TipTap keyframes 与 transition，提供重放、进度拖动和时间线观察。

| 文件 | 职责 |
| --- | --- |
| [motion-lab.tsx](motion-lab.tsx) | 动效 preset、播放与 scrub 状态 |
| [motion.scss](motion.scss) | 时间线和动效样本样式 |
| [motion.tokens.scss](motion.tokens.scss) | 样本局部视觉变量 |

这里的播放参数是本地预览状态，不属于全局 token 草稿协议。接入方见[基础画布](../foundations/README.md)，来源和采用边界见[工作台入口](../../../README.md)。
