# 管理计费目录组件

供目录各路由显示已发布定义、固定版本关系、供应商就绪状态和草稿编辑。

路由传入管理服务的类型化投影；`CatalogEditor` 调用 start/clone/export Actions，规则说明消费原生目录定义。

| 路径 | 职责 |
| --- | --- |
| [catalog-collection.tsx](<catalog-collection.tsx>) | 目录搜索、类型筛选和固定版本链接。 |
| [catalog-detail.tsx](<catalog-detail.tsx>) | 组合规则、关系、就绪情况和草稿入口。 |
| [catalog-bindings.tsx](<catalog-bindings.tsx>) | 区分当前就绪状态与保留的供应商映射。 |
| [catalog-readiness.tsx](<catalog-readiness.tsx>) | 显示原生就绪状态、原因及绑定信息。 |
| [catalog-relations.tsx](<catalog-relations.tsx>) | 用关系视图和表格展示单跳引用。 |
| [catalog-rules.tsx](<catalog-rules.tsx>) | 解释已发布版本的效果与定价策略。 |
| [catalog-editor.tsx](<catalog-editor.tsx>) | 管理会话草稿、创建/克隆、服务端校验和下载导出。 |

调整展示数据接口看 [目录展示契约](<../../../../../../saas-server/src/modules/administration/billing/console/catalog-contracts.ts>)；版本定义看 [原生目录声明](<../../../../../../saas-server/src/modules/billing/catalog/contracts.ts>)。

## Component scenarios

[Immutable catalog](<catalog.stories.tsx>) covers fixed-version product/package/meter rules, relationship links, full-search empty state, retained binding versus current readiness, and rejected/corrected draft validation. [Fixtures](<../../_components/scenarios/billing.fixture.ts>) use native contracts and synthetic test-account identities; [Action substitutes](<../../_components/scenarios/admin-billing.actions.preview.ts>) control validation. No provider verification, download or publication runs automatically. Browser and a11y evidence belongs to the remediation Task.
