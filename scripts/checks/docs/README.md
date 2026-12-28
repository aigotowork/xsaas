# 工程文档链接检查

根 `docs:check` 使用这里的检查器，覆盖项目入口与根 `docs/` 工程资料中的本地 Markdown 链接。

| 文件 | 职责 |
| --- | --- |
| [check-links.mjs](check-links.mjs) | 以 MDX/GFM parser 遍历链接节点，报告不存在的相对目标 |

检查器读取 `README.md`、`START-HERE.md`、`AGENTS.md` 并递归收集非隐藏工程文档目录。它确认路径存在，不证明内容职责、标题语义或运行行为正确。

文档组织见[文档地图](../../../docs/README.md)，目录入口写法见[README 编写指引](../../../docs/engineering-governance/readme-authoring.md)。
