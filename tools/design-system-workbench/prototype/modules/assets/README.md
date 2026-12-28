# 设计资产浏览画布

由工作台 shell 使用，读取生产 `assetInventory`、resolver 与 `AssetView`，按用途和类型检视真实资源及风格/模式回退。

| 文件 | 职责 |
| --- | --- |
| [asset-browser.tsx](asset-browser.tsx) | 搜索、分类、明暗对照、来源和许可详情 |
| [assets.scss](assets.scss) | 浏览画布结构与交互样式 |
| [assets.tokens.scss](assets.tokens.scss) | 本画布的局部视觉变量 |

资产声明与解析语义由[生产资产目录](../../../../../packages/ui/src/assets/README.md)拥有；此处的查看不写回资源。整体交互与限制见[工作台入口](../../../README.md)。

品牌样本通过 `AssetView` 使用真实 `ProductBrandMark` 源，所需的 `BrandMarkProvider` 由共同[浏览器入口](../../main.tsx)提供。几何来自当前所选应用的规范 logo 常量；本画布只拥有搜索、选择和主题对照，不复制品牌路径，也不将缺失 provider 改成占位样本。
