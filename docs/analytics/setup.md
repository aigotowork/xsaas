---
schema: document
description: 模板项目的 Google Analytics 配置、后台引导和报告准备
---

# 配置 Google Analytics

> [文档地图](../README.md) · [领域入口](README.md)

本指南面向模板派生项目的维护者。应用负责采集契约、同意、投递与元信息目录；图表和探索报告在 Google Analytics 管理。后台 `/admin/analytics` 汇总事件、接线范围、查询配方和配置步骤，并复用资源中心打开 GA Property。

## 为当前产品选择资源

每个独立产品使用明确的 GA4 Property；生产与开发／预览流量保持分离。不要把模板演示项目的 Property 或其他客户的资源复制到新产品，也不要把 workspace/tenant 当作另一个 GA 用户标识发送。

在 [Google Analytics](https://analytics.google.com/) 为当前产品创建或选择 GA4 Property，在 **Admin → Data collection and modification → Data streams → Web** 创建或选择网站数据流。维护者需要该 Property 的相应管理权限；本模板不接管 Google 登录，也不自动创建 Google 资源。

## 四个配置项分别负责什么

| 配置项 | 来源与作用 | 运行位置 |
| --- | --- | --- |
| `FEATURE_ANALYTICS_ENABLED` | 部署是否允许尝试采集；默认 `false` | Worker 普通变量 |
| `GOOGLE_ANALYTICS_MEASUREMENT_ID` | Web 数据流的 `G-...` Measurement ID；浏览器与 MP 使用同一数据流 | Worker 普通变量；安全投影后提供给浏览器 |
| `GOOGLE_ANALYTICS_PROPERTY_ID` | Property details 中的数字 Property ID；只用于定向打开报告 | Worker 普通变量；可选 |
| `GOOGLE_ANALYTICS_API_SECRET` | 同一 Web 数据流的 Measurement Protocol API secret | Worker Secret；只允许服务端读取 |

这些值不能互相替代。只填写 Property ID 可以打开报告，但不会启用采集。只有开关和有效 Measurement ID 时，浏览器路径可以工作；没有 MP secret 时，后端事实不会投递。四项格式正确也不证明 Google 已处理事件。

本地输入、setup 的 inspection／apply 和部署变量的关系见[项目配置说明](../setup.md)；可填写字段由 `apps/starter/config/definitions.ts` 统一声明，`apps/starter/host/.env.example` 由现有生成器维护。不要直接把整个环境对象传给前端或后台 DTO。

setup 只将显式提供且格式有效的三个普通输入同步到本地 `.env`／Wrangler vars，不上传到 GitHub Actions；MP secret 不参与自动同步。只读检查不写文件，apply 也不会为此上传 Worker Secret。

用不同项目名初始化模板时，既有资源 reset 会清空继承的 Measurement ID、Property ID 和本地 MP secret，将开关设为 false，并移除 Wrangler 中对应旧值。先完成新项目初始化，再为它重新选择 GA 并在同项目重跑时填入；即使初次改名时输入了新 GA 值，也会按继承值清理。setup 不能修改调用者 shell，重跑前要清除或替换继承的 export。同项目名重跑保留配置；同名 fork 需要维护者主动重新选择资源。此 reset 不读取或删除远端 Secret。

正式 Worker 的普通变量与 Secret 分别配置。MP secret 不放进 Wrangler vars、GitHub Actions variables、`NEXT_PUBLIC_*`、HTML、查询配方或事件 payload；也不在命令参数、聊天和截图中展示。Secret 的配置动作沿用项目的私密输入和 Worker Secret 流程；填写本地文件并不证明远端已有该 Secret。

## 避免自动采集与平台事件重复

在 Web 数据流的 **Enhanced measurement** 中，关闭自动 History page changes，并关闭自动表单、站内搜索、外链、下载、滚动和视频采集；这些动作没有经过平台字段白名单。移除页面上其他重复的 GA／GTM 安装。

应用已经使用单一 collector 手动报告页面访问，并设置 `send_page_view:false`。该参数不能替代 Property 中的增强衡量配置。私有路径只报告批准的路由模板；动态博客／文档正文、未知路径及未批准内容不自动进入 GA。

采集只在浏览器明确同意后开始。拒绝／未知不加载 tag，不回补拒绝期间的行为。撤回会停止后续采集和使待投递上下文失效，已经发送到 Google 的历史数据需要独立的数据删除流程。

## 从后台选择实际可用的场景

1. 打开 `/admin/analytics`，先看部署配置状态和事件目录中的源码接线范围。配置与事件接线是两个独立条件。
2. 按账号、协作、购买、内容等业务问题选择场景，确认需要的每个事件在当前产品中确实存在。没有独立商品详情页、明确搜索提交或产品首次价值事实时，不应仅为了补齐漏斗制造事件。
3. 使用后台 GA 入口打开已配置 Property；未填写合法数字 Property ID 时保留服务入口与缺项提示。
4. 在 GA **Admin → Data display → Custom definitions** 注册该场景实际使用的 event-scoped 参数。参数清单取自后台事件／查询视图和[事件契约](events.md)，不为账号／租户 ID 或任意自由文本建立维度。
5. 确认 `sign_up`、`purchase` 的 key event 设置，再按场景提供的步骤创建并保存 **Explore → Free form** 或 **Funnel exploration** 报告。

平台外链承诺直达 Property，不承诺将查询自动填入 Explore。后台的复制配方与 Property 链接分别提供操作方法和目标入口；不会出现另一套与 GA 争夺口径的后台图表。

## 查询配方与业务口径

Data API `runReport` JSON 是可复用查询定义。实际执行需要调用者自己的 OAuth 授权及 Property 读取权限；MP secret 不能作为报告 API 凭据。查询前确认自定义维度已注册，并通过 Google metadata／`checkCompatibility` 检查维度指标组合。

报告口径、日期、分页、过滤和限制由[原生场景目录](../../packages/saas-server/src/modules/analytics/catalog/scenarios.ts)统一管理。`runReport` 不表达有序漏斗；Explore 的 Within 是相邻步骤之间的间隔，不是从进入开始的累计期限。

GA 呈现取得同意且可被识别的人群趋势。完整账号、工作区、邀请关系、净收入、MRR、续费及财务对账来自 D1／Stripe。来源域名采用受控允许表，首版不转发 UTM／campaign 自由文本，因此不能把 GA 渠道图解释为完整获客归因。

## 配置完成与实际收数分开记录

后台只显示能从本地配置和源码证明的状态。tag 已加载、队列已投递或 MP HTTP 2xx 都不等于报表已出现数据。

首次为产品启用时，维护者应独立确认目标数据流、同意选择、页面数量、业务事实对应事件、自定义维度与所需报告的实际可见性，并记录 Property、观察时段、处理延迟及缺失范围。尚未在真实 Property 确认的项目保持“未确认”，不能由静态检查或已有示例数字代替。

排查顺序是：部署开关 → Measurement ID → 浏览器同意与阻挡 → 事件是否有真实生产者 → 后端同意上下文和时效 → MP Secret 与数据流配对 → GA 自定义定义、报告日期和处理延迟。更详细的职责与失败处理见[架构](architecture.md)。
