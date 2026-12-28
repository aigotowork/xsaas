# SEO 检查能力回归

验证规则输入与目录依据一致、管理员检查的接入顺序，以及有限 HTTP 观察如何形成报告。服务和传输通过局部依赖构造，不请求真实站点。

| 文件 | 职责 |
| --- | --- |
| [fixtures.ts](fixtures.ts) | 页面事实、目录、规则输入和 HTML / XML 生成辅助 |
| [input.test.ts](input.test.ts) | 输入配对、选择 / cursor、依据过期与报告裁剪 |
| [responses.test.ts](responses.test.ts) | 双 UA、完整响应、XML、重定向范围、预算与取消 |
| [service.test.ts](service.test.ts) | 授权 / 限流先于来源 I/O，复用服务端依据 |

被测入口见 [checks](../README.md)，底层解析用例见 [parsing](../parsing/README.md)；报告的支持边界见[检查设计](../../../../../../../docs/seo/checks.md)。
