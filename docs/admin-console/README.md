---
schema: document
description: 管理后台领域文档入口
links: [./design.md, ./shell.md, ./identity.md, ./cms.md, ./operations.md, ./convergence/README.md]
---

# 管理后台

本目录说明员工管理界面的导航、页面组织和交互。后台消费身份、计费、CMS、通信、SEO、配置与数据库等领域能力；具体规则和授权仍由各领域服务拥有。

| 文档 | 适用问题 |
| --- | --- |
| [总体设计](design.md) | 后台结构、页面模式、状态与跨领域交互 |
| [外壳](shell.md) | Provider、导航、AdminPage 与全局布局 |
| [客户与身份](identity.md) | 用户、工作区、访问凭据与身份操作 |
| [CMS](cms.md) | 内容集合、编辑、媒体与导航工作区 |
| [运维](operations.md) | 配置、调度、系统操作及管理凭据 |
| [既有模块收敛](convergence/README.md) | 计费、SEO、通信、数据库等后台页面组合 |

修改框架或页面结构先读[渲染与导航](../runtime/rendering-and-navigation.md)及[总体设计](design.md)；修改某领域操作时进入其领域文档和原生服务。当前交付与实际验证见[整合任务](../../.controller/admin-console/tasks/integration.md)。

## 10. 实施采用的结构

此节保留旧链接锚点；完整结构已移至[总体设计第 10 节](design.md#10-实施采用的结构)。
