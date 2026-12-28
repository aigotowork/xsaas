# 计费目录草稿页面

从目录详情或目录入口进入，准备已有对象的新版本或新的目录定义。

页面读取已发布 `CatalogDocument`，校验可选初始身份，交给 `CatalogEditor` 执行生成的草稿 Actions。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 组合草稿编辑器、返回路径和计费资源入口。 |

草稿状态、校验和导出实现见 [CatalogEditor](<../_components/catalog-editor.tsx>)。
