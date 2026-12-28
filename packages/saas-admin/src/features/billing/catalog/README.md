# 版本计费目录页面

让管理员查找固定版本的计费定义、查看规则关系与环境就绪情况，并准备新草稿。

页面调用管理目录服务读取展示投影；已发布规则来自计费目录，草稿操作由生成的管理员 Actions 执行。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 解析目录查询，读取当前语言的集合结果。 |
| [_components/](<_components/README.md>) | 目录集合、版本详情、关系、就绪情况和草稿界面。 |
| [[collection]/](<[collection]/README.md>) | 沿集合、ID、revision 定位固定版本。 |
| [bindings/](<bindings/README.md>) | 当前环境与保留的供应商映射。 |
| [editor/](<editor/README.md>) | 创建、克隆、校验并导出目录草稿。 |

版本规则见 [计费目录服务](<../../../../../saas-server/src/modules/billing/catalog/README.md>)；展示读取见 [管理目录投影](<../../../../../saas-server/src/modules/administration/billing/console/catalog.ts>)。
