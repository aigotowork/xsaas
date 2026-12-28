# CMS 文档与图标词汇

提供内容读取、图标选择和输入校验共同使用的纯声明，不加载编辑器扩展或服务器资源。

| 文件 | 职责 |
| --- | --- |
| [cms-content-nodes.ts](cms-content-nodes.ts) | 具名转出 UI 拥有的稳定 alert 文档节点名称，保持存储协议唯一 |
| [cms-icons.ts](cms-icons.ts) | 可选 Iconify 集合、显示标签、自定义图标前缀及其唯一校验函数 |

节点字符串的拥有者见 [alert-block](../../../../../ui/src/editor/nodes/alert-block/README.md)，远程图标与上传清理见 [CMS icons](../icons/README.md)。[导航](../navigation/README.md) 与 schemas 复用同一前缀规则，不再维护第二份允许集合。
