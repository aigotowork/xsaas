# 商业目录说明投影

把固定版本的商业定义与多语言说明关联，提供目录搜索、详情和引用关系。

[管理计费装配](../../../composition/billing/administration.ts) 和 [公共站点装配](../../../composition/content/public-site.ts) 选择打包说明；纯 registry/selectors 也供目录控制台与构建校验使用。

| 路径 | 职责 |
| --- | --- |
| [contracts.ts](contracts.ts) | 目录身份、说明注册表和查询投影 |
| [registry.ts](registry.ts) | 校验说明来源并绑定真实固定定义 |
| [selectors.ts](selectors.ts) | 按语言搜索目录、检查定义和引用关系 |
| [bundled.ts](bundled.ts) | 委托当前应用 `server/catalog-content.ts`；应用收集自己的 JSON，领域 registry 验证固定定义关联 |
| [index.ts](index.ts) | 服务端打包注册表的命名入口 |
| [registry.test.ts](registry.test.ts) | 说明身份及目录关联约束 |
| [selectors.test.ts](selectors.test.ts) | 搜索、详情及关系投影 |
| [sources.test.ts](sources.test.ts) | 已打包说明与真实定义及来源路径一致性 |

修改条款看 [Catalog](../catalog/README.md)，说明源见 [catalog-content](../../../../../../apps/starter/catalog-content/README.md)。
