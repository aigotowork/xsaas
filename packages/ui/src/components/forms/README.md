# 表单原语

提供输入控件，并把字段标识、描述和错误信息接到 React Hook Form。

Dashboard 表单消费这些控件；Checkbox/Select 复用 Base UI。FormMessage 通过 FormValidationProvider 使用特性层提供的校验消息格式函数；UI 不读取应用目录，未提供格式函数时保留原文。

| 路径 | 职责 |
| --- | --- |
| [input.tsx](input.tsx) | 原生单行输入与共享状态样式 |
| [textarea.tsx](textarea.tsx) | 原生多行输入 |
| [label.tsx](label.tsx) | 与输入关联的标签 |
| [checkbox.tsx](checkbox.tsx) | Base UI 选中状态与勾选图标 |
| [select.tsx](select.tsx) | 选择触发器、选项、分组与弹出列表 |
| [form.tsx](form.tsx) | FormProvider、Controller 及字段标签/描述/错误插槽 |

[select.stories.tsx](select.stories.tsx) 组合真实 Checkbox、Label、Select 与 Textarea，展示键盘选择、禁用与保留错误描述；只使用调用方本地状态，不提交偏好。

Base UI 的禁用选项仍可通过方向键聚焦以便发现，但 Enter 不改变选择；场景同时断言焦点与零选择变化。错误正文复用 `text-error-foreground`，与 FormMessage 使用相同的明暗语义角色。

`SelectContent` 已有的 `aria-label` 与 `aria-labelledby` 传给内部实际的 listbox；其余 Popup 属性与 ref 保留原有目标。调用方提供翻译后的名称或可见标签 id；两者同时提供时，原生 `aria-labelledby` 优先。键盘偏好场景断言真实列表的属性、可访问名称和重开后的命名。

键盘偏好场景使用真实浏览器按键验证非模态边界：Tab 从选项离开到备注框并关闭；Shift+Tab 由原生列表键盘处理器关闭并返回触发器，再后退到复选框。Escape 后重新打开并等待已选选项获得焦点，保留打开列表。原生隐藏焦点守卫的自动扫描结果与实际键盘跳转需要分别判断，不能关闭列表或改守卫属性来消除扫描失败；当前接收证据保留在所属 Task。

使用 Form 插槽前读 [AGENTS.md](AGENTS.md)；schema、提交与请求反馈由调用方拥有。分类导航见 [基础组件](../README.md)。
