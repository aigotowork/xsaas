# 编辑器共享工具

集中处理文档归一化、选区操作、editor 获取和命令失败订阅。

编辑控件、节点视图、CMS 表单与上传节点消费这些实现；工具不发起 CMS 请求。宿主订阅错误并选择呈现方式。

| 路径 | 职责 |
| --- | --- |
| [content.ts](content.ts) | 空文档基线与历史空值的可编辑归一化 |
| [editor-utils.ts](editor-utils.ts) | schema/选区查询、块转换、URI 检查与快捷键格式化 |
| [errors.ts](errors.ts) | 命令布尔结果、异常报告和可清理的通知订阅 |
| [use-tiptap-editor.ts](use-tiptap-editor.ts) | 显式 editor 或 EditorContext 访问；观察原生挂载、卸载与事务，并排除无 view/已销毁实例 |
| [use-tiptap-editor.stories.tsx](use-tiptap-editor.stories.tsx) | 原生 mount/unmount/替换/destroy 的命令可用性与状态回归；不伪造事务 |
| [content.test.ts](content.test.ts) | 内容归一化的输入与输出验证 |
| [errors.test.ts](errors.test.ts) | 错误通知与命令返回行为验证 |

完整导出看 [AGENTS.md](AGENTS.md)；上传工作流从 [CMS 编辑器](../../../../saas-admin/src/features/cms/_components/editor/README.md) 进入，界面接入条件见 [编辑器入口](../README.md)。

`useTiptapEditor` 使用 React 原生 external-store 订阅，快照是稳定的原生 `editor.state` 或 `null`。TipTap 的事务缓存不会因 view 首次挂载或 editor 身份替换自动失效，因此只订阅事务会让初始 Copy 等控件持续禁用；共享工具同时观察 mount/create/unmount，保持当前显式 editor 优先级与 EditorContext 回退。卸载/销毁立即撤销命令访问，重新挂载或替换实例恢复真实状态，不需要伪造事务。生命周期场景验证与实际 CMS Copy 的执行范围保留在对应 Task，源码存在不代表已验收。
