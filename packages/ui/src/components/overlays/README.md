# 浮层与对话框

组合具有焦点与可访问语义的对话框、菜单、弹层和说明。

站点移动导航使用 Sheet，通用确认组件和团队管理使用 Dialog；交互建立在各自 Base UI 原语上。

| 路径 | 职责 |
| --- | --- |
| [dialog.tsx](dialog.tsx) | 通用对话框、遮罩和标题/描述插槽 |
| [alert-dialog.tsx](alert-dialog.tsx) | 需要明确确认的操作对话框 |
| [sheet.tsx](sheet.tsx) | 从屏幕边缘展开的对话框 |
| [dropdown-menu.tsx](dropdown-menu.tsx) | 菜单项、子菜单、单选和复选项 |
| [配置对话框场景](../../../../saas-client/src/features/settings/settings-dialog.stories.tsx)、`dropdown-menu.stories.tsx` | 消费方验证产品 schema 与真实表单/对话框组合；菜单场景验证真实选择及键盘/焦点，无服务写入 |
| [contextual.stories.tsx](contextual.stories.tsx) | Tooltip 键盘访问、Popover 保留选择、AlertDialog 取消/确认、长 Sheet 的焦点循环与返回 |
| [command.stories.tsx](command.stories.tsx) | 命名的命令弹窗、调用方过滤/选择及无结果状态；不触发搜索服务或路由 |
| [popover.tsx](popover.tsx) | 上下文触发器与弹出内容 |
| [tooltip.tsx](tooltip.tsx) | 延时 provider、触发器和说明内容 |
| [command.tsx](command.tsx) | 基于 Combobox 的本地命令输入、列表和选择契约 |

组合 render、过滤或选择行为前读对应源码与 [AGENTS.md](AGENTS.md)；调用方提供翻译后的标题和关闭标签。

UI 菜单故事从 Storybook 共同宿主已选定的 catalog 取得断言文字，实际组件继续通过 `useMessages` 格式化；它不选择应用默认语言或复制产品配置。依赖身份领域 schema 和名称限制的对话框验证故事位于 settings 消费方，保留原来的明暗主题、字段错误、焦点循环与恢复断言。

Tooltip 的原生焦点处理要求 `:focus-visible`。其场景在 Vitest Browser Mode 通过公开 `vitest/browser` 动态使用现有 provider 的真实 Tab/Escape 输入，断言焦点可见性、独立名称和通过稳定 id 关联的描述；普通 Storybook 继续使用 Storybook 的交互 API。当前原生版本缺少 tooltip 角色的修复仍待生产写入释放，场景存在不代表该状态已验收。Sheet 等待原生焦点守卫的下一帧重定向及最终视口几何，Command 等待重开后的可见结果；均保留原来的焦点、可见性和内容断言。

命令空结果的 `CommandEmpty` 是持续挂载的 `status`，放在 `CommandList` 旁边；只有真实选项及其分组属于 listbox。调用方改变空提示的内容，不把提示伪装为选项。场景按原生 `status` 查询以兼容 live region 的不可见文本变更字符，并断言零选项及列表外的可见提示。
