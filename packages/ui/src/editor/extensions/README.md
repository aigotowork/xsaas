# 编辑器附加扩展

补充 Markdown 粘贴转换与可序列化的节点背景属性。

[CMS 编辑器](../../../../saas-admin/src/features/cms/_components/editor/README.md) 与工作台注册这些扩展；二者复用 [命令与选区工具](../utilities/README.md)，高亮控件的 node 模式依赖 NodeBackground。

| 路径 | 职责 |
| --- | --- |
| [markdown-paste-extension.ts](markdown-paste-extension.ts) | 识别 Markdown，调用宿主 Markdown parser 插入；失败保留普通粘贴回退 |
| [node-background-extension.ts](node-background-extension.ts) | 为指定节点扩展 backgroundColor 属性与设置/移除/切换命令 |

注册和选项见 [AGENTS.md](AGENTS.md) 与源码；schema 的宿主组装见 [基础扩展集合](../tiptap-base-extensions.ts)。
