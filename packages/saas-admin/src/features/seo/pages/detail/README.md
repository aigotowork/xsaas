# SEO 候选详情入口

以查询中的候选引用定位单页事实、解析结果和来源位置。

目录和检查结果导航至此；[screen.tsx](<screen.tsx>) 校验候选 query，调用 readAdminSeoPage，再由 SeoPageDetail 呈现并提供返回目录及检查操作。

| 路径 | 职责 |
| --- | --- |
| [screen.tsx](<screen.tsx>) | 候选校验、授权读取、无效参数提示和详情组合 |

详情内容见 [SeoPageDetail](<../../_components/seo-page-detail.tsx>)；候选引用输入见 [SEO 查询 schema](<../../../../../../saas-server/src/modules/seo/schemas/admin-seo-query.schema.ts>)。
