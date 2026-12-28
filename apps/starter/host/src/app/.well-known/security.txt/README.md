# 安全联系文本

为 `/.well-known/security.txt` 提供 RFC 9116 安全联系发现。

GET 消费 `publicSiteConfig` 与 `buildSecurityTxt`；配置失效或过期时返回不可用响应，避免发布新的虚假有效期。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 生成纯文本响应并禁止缓存 |

联系地址和有效期来自[公共站点配置](<../../../../../config/public-site.ts>)；面向访客的说明在[安全页](<../../[locale]/(marketing)/security/README.md>)。
