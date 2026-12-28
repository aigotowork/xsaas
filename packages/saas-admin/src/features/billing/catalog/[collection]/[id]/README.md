# 计费目录对象身份

在目录集合下按 ID 组织版本详情深链。

调用方使用固定 revision 链接；页面实现位于版本叶子，ID 与集合共同构成其输入。

| 路径 | 职责 |
| --- | --- |
| [[revision]/](<[revision]/README.md>) | 校验身份并读取一个确定版本的详情。 |

对象及版本声明见 [目录契约](<../../../../../../../saas-server/src/modules/billing/catalog/contracts.ts>)。
