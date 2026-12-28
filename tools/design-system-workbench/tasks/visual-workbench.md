---
schema: task
status: completed
agent: uitest-vofuro
description: Redesign workbench navigation and visual inspection around user tasks
---

# 工作台体验重构

原目标：浏览系统 → 对比样式 → 选中变量 → 直观调整 → 观察真实结果 → 保存草稿。第一版仅证明了来源覆盖，仍有导航重复、通用卡片不能表达尺寸、源码说明占据操作空间的问题。

布局：唯一的模块Tab；总览只在总览Tab显示，各模块不再挂模块总览。删除画布口号/重复覆盖数量/来源脚注。画布占主空间；右侧为选择项的视觉检查器，token完整索引在同一侧折叠/搜索，避免占用独立一列与基础画布的分组重复。

检查器：CSS值保留精确输入；颜色真实预览；长度/圆角有滑块+数值单位并反映实际CSS计算结果，不能parseFloat(var(...))。来源/引用/用途低频披露。字号用真实字样，动效用重放；禁止把本地预览参数说成持久化token。

协作：zaloga拥有foundations视觉模块及TokenVisual共享样本；vofuro拥有shell/检查器/总览/其他模块精简/最终聚合与文档。草稿schema和canonical实现保持同源。

验收：零重复总览；画布有效面积；选中→视觉调整→真实样本改变→reset；别名单位安全；四主题/明暗；窄屏选样本后编辑器可达；离线与草稿回放。设计观察可读实际渲染图，常规测试仍用DOM/几何/axe。保留全仓要求的检查但不无目的重复。

## 交付

2026-11-02完成。总览只在独立Tab挂载；去掉口号与重复解释，画布扩到1440px视口中的1120px。右侧统一检查器和按需展开的变量目录；窄屏选样本直接展开，矮窗口目录独立滚动。

基础画布采用七个视觉用途；样本与检查器共用TokenVisual。长度按真实几何/明确缩放刻度、间距按padding/gap盒模型、圆角按轮廓、字体按实际字样表示。px/rem转换不写覆盖，编辑才改变真实画布。MotionLab消费canonical动画，可重放、暂停和拖进度，支持减少动态效果。字号和动效的本地设置未扩充99项草稿协议。

在线5184与独立file://产物均通过13组场景、56个主题/页面状态的axe检查：0 violation、0 pageerror，离线0 HTTP(S)请求。保留32个组件、公共类变体和真实Drawer/滚动、88个编辑器TS来源/40图标、157资产绑定的回归。自动检查发现的Ocean暗色文字对比在canonical主题修复；离线变量与window.axe冲突通过strict闭包修复。失败记录保留真实运行时错误与步骤，不依赖截图判断测试成功。

独立与全仓类型检查、定向Oxlint、全部原型及相关主题Stylelint通过，原型样式0 warning。全仓unit为501文件通过、3项超时，原3文件单worker重跑10/10通过；全仓lint当次被其他API key文件的2个error阻断。Fallow实际完成并保留共享工作区发现，不声称全仓全绿。命令、证据与时点见[当前验证](../verification/README.md#当前视觉与交互重构)。

使用[开发入口](http://127.0.0.1:5184/)或构建后的[单文件HTML](../../../apps/starter/.build/design-system-workbench/design-system.html)。来源与构建边界见[README](../README.md)，研究取舍见[research](../research.md#可视化调节与基础样本2026-11-02)。本轮没有新增依赖或写回用户风格到生产源码。
