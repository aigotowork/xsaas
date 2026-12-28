# 标准发现路由

承接密码管理器和安全研究者使用的 `.well-known` 机器入口。

请求直接进入 Route Handler；本地化目标和文本生成委托给 `@xsaas/saas-server/modules/public-site`。

| 路径 | 职责 |
| --- | --- |
| [change-password/](<change-password/README.md>) | 按请求语言重定向到已有改密流程 |
| [security.txt/](<security.txt/README.md>) | 输出有固定有效期的安全联系文档 |

机器路由的语言边界见[i18n 路由](<../../../../../../docs/i18n/routing.md>)；公开站点发现约定见[公共站点设计](<../../../../../../docs/public-site/README.md>)。
