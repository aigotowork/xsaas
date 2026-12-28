# 共享格式表达

为页面、邮件、组件和 API mapper 提供展示及 wire 表达。按叶子导入，保持 locale 显式输入；格式化不读取请求、身份或数据库。

| 文件 | 职责 |
| --- | --- |
| [format-date.ts](format-date.ts) | 按语言与项目时区表达日期、时间和相对时间 |
| [format-price.ts](format-price.ts)、[currency-units.ts](currency-units.ts) | 按币种 minor unit 换算并格式化金额 |
| [iso-timestamp.ts](iso-timestamp.ts) | API 边界的 ISO 时间与可空时间表达 |
| [name-initials.ts](name-initials.ts) | 姓名缩写 |
| [日期测试](format-date.test.ts)、[金额测试](format-price.test.ts) | 语言、时区、币种单位与舍入行为 |

技术工具归属见[父目录](../README.md)；语言配置由 [i18n](../../../../../i18n/src/README.md)拥有，金额业务规则由 [Billing](../../../modules/billing/README.md)拥有。
