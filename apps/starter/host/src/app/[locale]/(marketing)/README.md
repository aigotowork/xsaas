# 公开站点页面组

承接首页、产品说明、定价、博客、Docs 和开发者接入的本地化页面。

布局供应 marketing 消息与 SiteShell；页面通过 application 读取内容、价格和 SEO，具体身份、计费与内容规则由所属领域提供。

| 路径 | 职责 |
| --- | --- |
| [layout.tsx](<layout.tsx>) | 站点外壳与消息边界 |
| [page.tsx](<page.tsx>) | 组合首页区块与 FAQ JSON-LD |
| [_components/](<_components/README.md>) | 公共内容区块与首页组件 |
| [_layouts/](<_layouts/README.md>) | 信息页的共享介绍与正文框架 |
| [about/](<about/README.md>) | 模板能力与定制路径 |
| [contact/](<contact/README.md>) | 公开联系渠道及报告指引 |
| [feedback/](<feedback/README.md>) | 反馈提交表单 |
| [security/](<security/README.md>) | 安全边界与漏洞报告渠道 |
| [status/](<status/README.md>) | 外部状态入口与 Worker 健康探针链接 |
| [pricing/](<pricing/README.md>) | 商品、价格与已有账单入口 |
| [changelog/](<changelog/README.md>) | 基线能力说明与博客订阅 |
| [blog/](<blog/README.md>) | 文章列表、作者、标签与详情 |
| [docs/](<docs/README.md>) | 内容文档与 API/认证/MCP 指南 |
| [integrations/](<integrations/README.md>) | Agent 客户端连接与协议入口 |
| [skills/](<skills/README.md>) | 产品 Skill 预览、版本与下载 |
| [swagger/](<swagger/README.md>) | 按需打开交互式 API 浏览器 |

页面能力与边界见[公共站点设计](<../../../../../../../docs/public-site/README.md>)；新增页面的登记入口见[公共路由声明](<../../../../../config/constants/public-site/public-routes.ts>)。
