# Ocean 导航主色配对

状态：已修复；由 tools/design-system-workbench/tasks/visual-workbench.md 聚合复验。

七类基础样本 × 四风格/模式检查发现：Ocean dark 的 sidebar-primary 背景是浅蓝，sidebar-primary-foreground 沿用浅色文字，实际对比度1.88，低于大字3、小字4.5要求。

dark 导航主色文字改为引用 primary-foreground，沿用同一主色已配好的深色文字；不改导航背景或全局主色。主色与导航主色用途对应，后续调整需检查实际色对。工作台的56状态自动可访问性场景保留此回归。
