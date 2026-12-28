# 定价展示组件

为公开定价页渲染商品、权益比较、周期选择和常见问题。

父页面供应 PublicPricingProduct；服务器渲染价格和账单入口，客户端仅处理周期交互及浏览器分析上报。

| 路径 | 职责 |
| --- | --- |
| [pricing-offers.tsx](<pricing-offers.tsx>) | 按周期组织套餐/附加项、比较表及购买入口 |
| [pricing-periods.tsx](<pricing-periods.tsx>) | 承载服务器内容的月/年 Tabs |
| [pricing-faq.tsx](<pricing-faq.tsx>) | 本地化计费常见问题 |
| [pricing-analytics-card.tsx](<pricing-analytics-card.tsx>) | 商品曝光与选择的浏览器分析边界 |
| [pricing.stories.tsx](pricing.stories.tsx)、[pricing.fixture.ts](pricing.fixture.ts) | 原生公开定价 reader 读取当前销售目录；比较、键盘月/年切换、停购联系入口和空目录 |
| [pricing-faq.stories.tsx](pricing-faq.stories.tsx) | 真实计费问答的键盘展开、切换及保留展开态的 a11y 检查 |
| [pricing-analytics-card.stories.tsx](pricing-analytics-card.stories.tsx) | 使用共享 Storybook 的原生目录分析投影和本地 reporter，验证可见商品在就绪后补报一次及不可购买商品不报告 |

场景复用宿主 Intl、明暗主题和桌面/窄屏实例。配置与 readiness 端口为确定性替身，商品定义、权益与文案均来自真实目录；链接只断言目标，不执行付费。共享宿主仅替换应用分析装配，原生商品验证和曝光观察仍执行；不创建 tag、身份、存储或供应商请求。真实指针选择、Google 收集及服务器购买确认保留在各自浏览器/集成边界。

分析装配替身由[共享 Storybook mocks](../../../../../../../../../tools/storybook/mocks/README.md)拥有，与其他场景复用同一实现。

周期 Tabs 保留 Base UI 的手动激活：方向键仅移动焦点，Enter 激活新周期；场景验证两阶段的焦点、选中态、节点身份和面板关联。每个周期内容单独使用 Suspense，异步服务器内容不会隐藏 tablist。浏览器项目使用原生键盘输入，普通预览保留 Storybook 键盘回退；场景直接等待键盘 API，再用默认 waitFor 观察实际 DOM 提交，act 环境由框架拥有。比较表的具名、可聚焦 region 独占水平滚动，通过共享 Table 的 `containerOverflow="visible"` 保留内层原生表格和 caption，避免嵌套滚动。商品入口直接使用具名 Link 和共享 buttonVariants，保留原生导航语义与相同外观。

价格数据从[定价页面](<../README.md>)进入；商品定义与权益见[Billing](<../../../../../../../../../packages/saas-server/src/modules/billing/README.md>)。
