# 风格与明暗

| CSS 风格 | Light / dark | 设计意图 |
| --- | --- | --- |
| [default](default.theme.css) | 都声明完整颜色角色 | 保留原有 stone 配色、营销 amber 和圆角；muted 文字略微加深以达到 4.5:1 |
| [ocean](ocean.theme.css) | 都声明同一组角色 | 冷色中性表面与蓝色主操作，用来验证风格可替换性 |

`data-design-theme` 选风格，`.dark` 选明暗。未指定风格时使用 default；next-themes 继续决定应用明暗。不新增 localStorage、系统偏好监听或第二个主题状态源。快速试用：在当前页面的 `html` 设置 `data-design-theme="ocean"`；移除属性恢复默认。正式产品若增加风格偏好，必须由其 SSR/配置 owner 输出该属性，不能只在挂载后补写。

表单错误文字使用 `--error-foreground`，由每个风格的明暗声明供应；`--destructive` 及配对 foreground 继续服务破坏性操作。原生 Storybook [Dialog 表单场景](../../../saas-client/src/features/settings/settings-dialog.stories.tsx)验证默认风格明暗下的实际错误文字对比。

```html
<html data-design-theme="ocean" class="dark">
```

每个风格覆盖完整语义集合，组件不按风格名称分支。默认风格可在带 `data-design-theme="default"` 的局部画布恢复。并排画布可以分别声明风格/模式；Tailwind 的 `dark:` 选择器仍跟随祖先 `.dark`，因此不同明暗的完整组件预览应使用独立文档/iframe，不能声称嵌套 light 画布能取消所有 `dark:` 工具类。

新增主题必须声明所有公共颜色角色、配对 foreground、基础圆角，并解释设计意图；半径不能使减量别名为负。需要检查实际控件的正常/悬停/禁用/焦点状态、文字对比、移动布局和已知溢出边界。静态覆盖完整性不等于视觉验收或完整 WCAG 合规。

当前主题包只控制浏览器 CSS。后台 Ant Design 仍使用 `AdminConsoleProvider` 的算法与 seed；TipTap 的保存内容颜色保留 `--tt-*` 约定；邮件/OG/图标品牌具有自己的静态适配。素材解析接受 `{ style, mode }`，但其目录未声明 ocean 素材包，不能自动声称整站统一换肤。后续适配应消费同一上层主题选择，并在各渲染器的能力边界内映射。
