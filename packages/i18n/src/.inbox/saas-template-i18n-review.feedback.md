---
schema: document
description: SaaS 模板 i18n 当前架构、使用缺陷、扩展成本及改进建议的源码审查
---

# SaaS 模板 i18n 设计与使用审查

后续用户已授权实施；以下保留审查时的证据。资源分块、类型化引用、复核流程、格式化修复及缓存的当前实现和验证状态见 [实施任务](../../../../.controller/i18n-foundation/README.md) 与 [当前 i18n 指南](../../../../docs/i18n/routing.md)。

本次按用户要求分析当前工作区，不修改生产代码。覆盖语言解析与导航、服务端/客户端边界、消息供给、目录契约、日期金额、邮件及代表性业务调用；浏览器旅程只读现有测试，没有重新运行 E2E，也未核对线上部署。工作区存在其他进行中的修改，以下证据描述本次检查时的源码状态。

结论：现有方案具备良好的路由和运行时基础，适合继续演进。主要问题是消息依赖与 provider 范围容易脱节、部分格式化规则不一致，以及翻译内容和新增语言的工程流程尚未形成完整契约。没有证据支持为了这些问题整体替换 use-intl 或重写语言路由。

## 当前责任与调用关系

```mermaid
flowchart TD
  Request[URL / Cookie / Accept-Language] --> Route[resolveRequestLocale / decideLocaleRoute]
  Route --> Proxy[proxy 转发可信 locale header]
  Route --> Edge[边缘页面缓存使用相同路由决策]
  Proxy --> RequestAPI[getLocale / getTranslations]
  Params[公共页面 locale 参数] --> Translator[getTranslator 显式 locale]
  RequestAPI --> Translator
  Translator --> Catalog[按语言加载目录]
  Catalog --> Scope[getClientMessages 按 namespace 选择]
  Scope --> Provider[AppIntlProvider]
  Provider --> Hooks[useLocale / useTranslations / useFormatter]
  Payload[邮件任务显式 locale] --> Translator
  Choice[用户切换语言] --> Save[保存账户偏好]
  Save --> Cookie[写 locale Cookie 后整页导航]
```

图中的箭头表示数据流或调用。当前请求语言、账户长期偏好和异步邮件语言是不同的输入，不应合并成一个隐含的全局状态。

值得保留的部分：

- [语言路由](../routing/middleware.ts)为纯函数；proxy 和边缘缓存复用相同的解析、路径规则，避免缓存语言与渲染语言分歧。
- 唯一的 `[locale]` 根布局提供正确的 `html lang`；locale header 在 proxy 被覆盖或删除，不能直接信任客户端传入值。
- [server.ts](../../../saas-vinext/src/i18n/server.ts)与[translator.ts](../translator.ts)区分请求作用域和显式 locale；公共页面、API/MCP、邮件任务无需借用 App Router 请求上下文。
- 请求内读取使用 React cache，惰性目录及无请求状态的 translator 按 isolate 复用；没有把可变用户语言放进模块级状态。
- Cookie 只由明确的选择或登录交接写入；中间件只读，有利于公共页面缓存。
- 客户端已有 namespace 范围控制；目录测试检查键完整性、顺序、非空、ICU 语法、占位符和富文本标签，且有孤立文案扫描。
- Ant Design、Pro Components、Stripe Elements 已接入当前语言；不能把第三方组件一概归为“未做 i18n”。
- metadata 提供 self-canonical、hreflang 和有条件的 x-default；邮件任务携带 locale，消费时无需请求上下文。
- 业务错误优先携带稳定 key，在展示边界翻译；机器错误码和协议内容保持稳定。

## 已确认的问题

### 1. P1：auth 和 marketing 漏供共享错误消息

证据：[client-namespaces.ts](../client-namespaces.ts)的两个范围没有 `Errors`，但[useAppAction](../../../saas-client/src/hooks/use-app-action.ts)调用 `useTranslations("Client.Errors")`。登录、注册、邮件验证、邀请接受及公开反馈表单直接使用该 hook。

嵌套 provider 替换父 messages；根 provider 也没有该 namespace。因此即使完整 JSON 有翻译，当前子树仍无法读取，错误兜底调用可能显示 `Client.Errors.unexpected`，并触发 use-intl 缺消息诊断。服务器已提供本地化 message 的错误分支通常仍可正常显示，不能据此声称所有错误文案均失效。

本次 `client-namespaces.test.ts` 的 marketing/auth 两项真实失败，均指出缺 `Errors`。这是当前缺陷，也说明已有保护能发现问题。

建议：先补齐这两个 scope；共享操作反馈引入新 namespace 时同步检查所有消费范围。随后用缺失 serverError.message 的失败路径验证真实兜底，而非只测正常登录。

### 2. P2：Accept-Language 未排除不可接受的语言

证据：[resolve-locale.ts](../routing/resolve-locale.ts)解析质量值后只过滤空 tag；协商遍历不再读取 quality。

直接执行当前函数：

| 请求头 | 当前结果 | 问题 |
| --- | --- | --- |
| `es;q=0` | `es` | q=0 表示不可接受，仍被选中 |
| `es;q=0, fr;q=1` | `es` | 没有可服务的可接受匹配时，仍选了明确排除的语言 |
| `es;q=bogus` | `es` | 无效值被转成 0 后仍进入候选 |
| `es;q=-1` | `es` | 越界值仍进入候选 |

建议：明确质量值合法范围，过滤 q=0 和无效候选；无可接受匹配时走项目明确的默认回退。补这些边界，不需要重写现有路由。

### 3. P1（启用其他币种时）：最小货币单位换算存在相互冲突的实现

证据：[format-price.ts](../../../saas-server/src/runtime/utils/formatting/format-price.ts)无条件 `/100`，但其契约及[商品价格 schema](../../../saas-server/src/modules/billing/catalog/schemas.ts)接受一般币种。公开价格、订阅卡片和部分账单警告使用该函数。[commerceMoney](../../../saas-server/src/modules/administration/billing/console/commerce-presentation.ts)及客户订单金额组件则按币种小数位换算。

直接执行 `formatPrice({ amount: 1000, currency, locale: "en" })`：USD 为 `$10`；JPY 为 `¥10`，应为 `¥1,000`；KWD 为 `KWD 10`，其三位小数语义应对应 1 个主要单位。当前随附上架商品使用 USD，未证明线上存在金额事故，但底座宣称一般币种时这个契约不成立。

建议：统一最小单位、币种及展示换算规则，复用已有正确实现的知识，消除多份 `/100` 和币种位数计算。支付供应商对特定币种存在特殊单位约定，应由金额契约明确，不能只把 ISO 默认位数当作所有支付操作的答案。验证 USD、JPY、三位小数币种和实际供应商支持范围。

### 4. P2：客户端消息拆分在后台仍过粗

证据：[CLIENT_MESSAGE_SCOPES.admin](../client-namespaces.ts)包含整个 `Admin`。单个用户管理页面也会获得 CMS、SEO、账单、配置等其他后台领域的文字；`app` 范围也同时包含多个客户业务。

本次按实际 namespace 列表重建 `getClientMessages` 的 JSON 选择，并用 `Buffer.byteLength` / `gzipSync` 测量英文消息：

| 范围 | JSON 字节 | gzip 字节 |
| --- | ---: | ---: |
| root | 1,916 | 900 |
| marketing | 6,132 | 2,493 |
| auth | 10,642 | 3,192 |
| app | 43,464 | 13,627 |
| admin | 270,994 | 81,018 |

这是消息对象大小，不是实测 RSC 网络流量、增量导航流量、页面总大小或 JavaScript bundle 大小。实际编码、压缩及布局复用仍需测量。按语言动态 import 已解决不同的问题，不能据此推导所有客户端消息都足够小。

建议：先区分后台共享 chrome 和用户、CMS、SEO、账单等领域范围，沿现有 provider 机制继续细分，实际测量首次访问和跨领域导航。保留显式且可审查的供给契约，不急于制作另一套复杂自动依赖框架。

### 5. P2：键名安全尚未覆盖 ICU 调用参数

证据：[use-intl.d.ts](../use-intl.d.ts)从 JSON 推断消息形状，但 JSON 字符串值扩大为 `string`。安装版本 use-intl 的 `TranslateArgs` 在 `string extends Value` 时允许可选的任意参数记录。因此“键存在”受保护，并不代表 `{count}` 必传且只能传数字。

[messages.test.ts](../messages.test.ts)比较不同语言的占位符名称，并检查 ICU 可解析；它没有把每个实际调用与该消息要求的参数做静态关联。其 ICU 解析测试有意忽略缺参数产生的 FORMATTING_ERROR，不能当作调用参数检查。[ActionErrorMessageParams](../../../saas-server/src/contracts/action-error.ts)同样是与 key 无关联的通用记录。

建议：利用当前 use-intl 已有的 ICU 类型推断能力，在现有构建流程生成保留字面量的消息类型，或提供更小的参数契约生成；先比较现有工具支持与代价。使 translator 和错误展示共用相同的 key→参数关系，不新增业务翻译 DSL。用缺参、错参及正常调用的类型案例验证。

### 6. P2：翻译成句不充分，复数和拼接仍有遗漏

证据：[英文目录](../messages/en.json)中 `Client.Common.moreTags` 为 `{count} more tags`，`Client.Admin.CustomerApiKeys.total` 为 `{count} records`；西班牙语分别是 `{count} etiquetas más`、`{count} registros`。count=1 会产生语法错误。目录其他位置已采用 ICU plural，因此问题是实际使用不一致，而非框架不支持。

订阅卡片、附加项和 catalog 详情还存在“金额字符串 + 本地化单位/周期”的拼接。对于需要不同语序、空格或完整语句的语言，这增加翻译限制。

建议：对确实会出现单复数的消息用 ICU plural；整句消息携带 price、interval 等参数。不要把所有带 count 的文案机械改为 plural，也不要要求中文复制英语的所有复数分支。覆盖 0/1/2、较大数和西班牙语场景。

## 模板化的具体扩展负担

### 7. P2：增加语言尚不是一个完整、局部的变更

[README](../../../../README.md)列出 config、catalog loader、目录文件、旗帜和 date-fns 映射，但未列出[后台 provider](../../app/[locale]/(app)/(admin)/admin/_components/console/console-provider.tsx)中的 `COMPONENT_LOCALES` / `PRO_LOCALES`。后两者也没有声明为 `Record<Locale, ...>` 的完整适配契约。新增语言后相关索引通常会由 typecheck 暴露，但扩展者仍须理解并修复分散的映射，不能照着当前清单完成扩展。

语言协商始终 `tag.split("-")[0]`，只适合目前的基础语言集合。添加 `pt-BR`、`zh-Hant` 等后，即便它们注册为 locale，浏览器协商也无法精确匹配。当前 `zh-Hant-TW` 会得到 `zh` 的简体目录；只有简体时可作为产品回退，但不能认为已支持繁体。

建议：纯配置维护路由 locale、用于 Intl 的语言标记、名称、OG locale 和方向等描述；重型组件 locale 适配继续放在各自消费模块，用 `satisfies Record<Locale, ...>` 检查覆盖，避免把 antd 导入 Worker 热路径。完善新增语言清单，协商先精确匹配，再按明确的语言/文字系统回退。并非所有地区差异都需要独立翻译目录。

当前三种语言都是 LTR；`RootShell` 没有 dir、Ant Design 没有 direction，不是现有语言的缺陷。若扩展阿拉伯语或希伯来语，需要同时落实方向、布局及图标验证，不能只加 JSON。语言切换整页导航是当前 Vinext 集成选择，也不单独判为错误。

### 8. P2（取决于产品）：语言、时区与格式偏好仍未分离

[config.ts](../../../../apps/starter/config/i18n/config.ts)、provider、translator 与大多数日期 helper 统一 UTC，成功避免了服务端/浏览器默认时区造成的 hydration 差异。这是有效的当前策略；“数据库存 UTC”本身却不意味着用户必须以 UTC 看时间。

语言为英文的两个用户可能分别位于纽约和伦敦；活动、预约、账单截止日期需要明确展示时区。部分页面直接调用日期 API，未显式带相同 timeZone。日期值还需区分“某个瞬间”和“仅年月日”，避免用同一套转换规则。

建议：保持当前确定性的 UTC 默认，先对承诺 UTC 的界面明确标注。如果产品确需本地时区，再把 timezone 作为与 locale 独立的明确偏好传给服务端和客户端；不会因为切换语言而改变业务时间计算。只在确有地区格式需求时扩展格式 locale。

### 9. P2：目录完整性较强，翻译更新与运行时可观测性较弱

每种语言本次均有 6,006 个字符串叶子，键集合一致；文件大小分别为 en 443,618、es 479,689、zh 421,034 字节。体积是定位维护和加载问题的线索，并不是拆文件的充分理由。

目录测试可以发现新增 key 未翻译，却不能发现英文语义变了而其他语言仍保留旧译文，也不证明术语、语气、复数及业务含义正确。[provider](../provider.tsx)和[translator](../translator.ts)未配置项目级 onError/getMessageFallback，依赖库的默认错误日志和原始 key 回退。严格齐全目录策略可以保留，但运行时仍可能因 scope 或动态 key 出错。

建议：先建立术语表、消息上下文及原文变更后的待复核流程；按领域明确翻译维护责任。需要工具支持时再接现有本地化平台或轻量脚本，不先自建翻译管理系统。统一记录缺消息/格式化失败的 locale、namespace、key，避免记录插值中的用户数据；对面向用户的失败定义可理解的回退。伪本地化、长文本和代表性页面浏览器验证补充语义/展示检查，不替代人工语言审阅。

### 10. P2/P3：展示边界和静态治理仍有已知盲点

[i18n 治理说明](../../../../docs/engineering-governance/i18n.md)已如实声明：硬编码规则不追踪变量、对象配置、跨模块来源，以及 Ant Design message/notification。不能因为 lint 无告警就宣称所有可见文案已本地化，也不宜为补盲点马上开发全程序数据流分析。

具体可改的调用是[图片上传节点](../../app/[locale]/(app)/(admin)/admin/cms/_components/editor/image-upload-node/image-upload-node.tsx)：抛出已翻译 Error 后，通过 `error.message === t(...)` 判断错误类别。当前翻译和错误身份耦合，应使用稳定错误码/键或明确的结果类型，再在显示处翻译。其余使用 `ActionError` 稳定 code/reason 的模式应保留。

邮件模板携带 locale 是优点；团队邀请固定采用邀请人语言、封禁/解封邮件固定英文，是当前有说明的业务选择。团队邀请目标若已有明确偏好，可在未来设计中讨论优先采用收件人语言。封禁邮件在源码明确要求保留英文，本次不将其当作漏翻译，任何调整应作为业务策略变更。

## 建议落地顺序与验收

| 次序 | 变更 | 主要验收 |
| --- | --- | --- |
| 1 | 补齐共享错误 namespace，修 q 值过滤，统一最小货币单位契约 | 现有 scope 测试转绿；缺失 message 的错误兜底；q=0/非法 q；不同币种展示 |
| 2 | 后台按领域供给消息，完善语言注册和第三方适配清单 | 首次访问/跨领域导航体积；新增一种语言的完整扩展；现有 en/es/zh 回归 |
| 3 | ICU 参数类型、计数文案和整句翻译 | 缺参/错参类型失败；0/1/2 文案；各语言真实页面 |
| 4 | 原文变更复核、统一错误观测和展示检查 | 原文改动能被标记待复核；缺 key 可定位；伪本地化和长文本检查 |
| 按产品需要 | 地区格式、用户时区、RTL、收件人语言策略 | 明确的用户场景和单独验收；不作为所有模板分支的前置成本 |

语言解析、导航、消息翻译、格式化、业务内容及翻译流程继续有各自明确责任。保留仓库内门面和 use-intl；新增能力优先复用既有 API 和检查，不统一塞进新的 i18n service，也不凭本次审查承诺更换路由或翻译依赖。

## 针对分块加载和符号引用的架构建议

用户补充关注两点：按业务块实际加载资源，以及用可反查引用的消息对象/函数代替调用点字符串。两点应形成同一个消息模块契约，分别验证加载与类型能力。

### 当前加载能力的准确边界

| 层次 | 当前支持 | 仍缺少的能力 |
| --- | --- | --- |
| 语言 | 动态 import 当前语言 JSON，不会每次加载所有语言 | 无需为这一点重写加载器 |
| 服务端业务块 | getTranslator 虽可绑定 namespace，loadCatalog 仍取完整语言目录 | locale × 业务模块的独立资源与惰性 loader |
| 客户端消息供给 | getClientMessages 从完整目录选择子树，随 RSC 传给 provider | 按后台领域进一步细分，避免大范围父 namespace |
| 单条消息 | JSON 对象按 key 运行时查找 | 不能假定打包器会从整个动态 JSON 自动裁掉未使用键 |

不能把“拆成多个文件后由 index 全量 import 并合并”称为按需加载；也不能把 `t("key")` 改为 `t(keys.key)` 就当作实现了资源分块。

### 四种不同的类型与依赖保证

| 保证 | 当前情况 | 目标 |
| --- | --- | --- |
| key 是否存在 | 已有 use-intl AppConfig 增强，拼写错误会报错 | 保留 |
| 参数名、必填与类型 | JSON 字面量扩大为 string，关联不完整 | 保留字面量的生成声明，复用 use-intl ICU 推断 |
| 消息是否是真实符号引用 | 字符串调用缺少普通属性/函数的引用关系 | 从消息源生成可导入的符号或函数 |
| 所需资源是否在当前 provider 下 | TypeScript 不会自动证明 React 祖先供给关系 | 静态模块清单、构建检查与失败路径测试 |

本次用已安装 `tsrs` 对真实 JSON 做独立编译验证：`t("cancle")` 报 TS2345；`t("moreTags")` 和 `t("moreTags", {wrongName: "not a count"})` 无诊断。对保留 `"{count, number} items"` 字面量的 createTranslator，漏参数报 TS2554、count 传字符串报 TS2322、count 传 3 正常。临时源码已删除，没有修改项目类型配置。

### 推荐的模块与加载机制

以稳定业务能力和加载边界组织资源，例如 `messages/auth/en.json`、`messages/common/en.json`、`messages/admin/users/en.json`、`messages/admin/cms/en.json`。新增语言是在对应模块增加资源。模块大小由使用边界决定，不要求每个组件各有一个词包，也不要求每条消息产生一个网络请求。

1. 构建时读取消息源，生成显式动态 import 清单、模块描述及保留 ICU 类型的信息；静态可枚举的路径让 Vite 能切块。手工维护另一份 MessageKeys 对象会产生双重事实源，应避免。
2. 页面或布局显式选择 common 和所需业务模块。共享组件携带其消息模块依赖，新增 hook 依赖同时受供给检查；不继续使用一张覆盖全后台的大 namespace 清单。
3. 服务端按 `(locale, module)` 加载和复用不可变目录/translator；调用一个 namespace 不会先取整种语言的所有文案。仍保持显式 locale API，API/MCP/任务无需 App Router 上下文。
4. 仅把客户端实际需要的模块送入 provider；服务端专用文案留在服务端。延迟打开的复杂工作区可在进入边界时加载对应模块，提前预取则作为明确的体验选择。
5. 模块、消息符号、参数类型和加载清单由同一源生成。React provider 供给仍需检查，生成类型不会自动证明所有异步 UI 路径正确。
6. 不把请求语言设成可变的进程全局变量；服务端语言上下文必须按请求隔离。不可变编译资源优先复用 bundler 版本化与 isolate 缓存，不因分块自动增加 D1/KV 读写。

以下只是建议的消费 API，项目尚未实现：

```tsx
import { authMessages } from "@/i18n/generated/auth";

const msg = useMessages(authMessages);
msg.signIn.heading();
msg.teamMembers({ count: 3 });

// 服务端等价入口，显式指定 locale：
const serverMsg = await getMessages({ locale, module: authMessages });
serverMsg.signIn.heading();
```

这里的成员由资源生成，不能手工实现每条消息的 wrapper。属性/函数具备真实符号引用，参数具备关联类型；重命名后未迁移的调用应编译失败。运行时仍可使用 use-intl 处理 ICU 和富文本，不需要自研语言语法或 plural 规则。

这个方案提供业务模块级加载。若要求“每条消息都是独立生成函数，并由打包器按引用裁剪”，应优先评估已有编译型方案，不能把上述 runtime 模块方案包装成已实现消息级 tree-shaking。

### 现有方案与替代方案的判断

| 方案 | 优点 | 本项目代价与判断 |
| --- | --- | --- |
| 保留 use-intl，分块目录并生成类型/符号入口 | 复用现有 ICU、富文本、RSC、路由和错误边界；满足模块级加载与可追溯调用 | 当前优先建议；生成层只管资源与调用契约，保持范围小 |
| Paraglide | 编译生成普通消息函数，真实 import 引用和消息级 tree-shaking 更直接 | 若函数式消息成为模板核心方向，值得做代表性样例对比；需核验现有 ICU/富文本、RSC、Worker 请求隔离及实际产物 |
| Lingui | 编译消息目录、宏提取和动态目录加载有现成工作流 | 适合同时改造原文提取与翻译流程；本项目迁移范围明显大于补齐当前契约 |

按官方资料，Paraglide 的普通消息函数可以 tree-shake；按语言的静态裁剪另有 experimentalStaticLocale，仍属实验性/选择性机制。不能承诺换库后天然同时实现“仅当前语言、仅当前业务块、仅已引用消息”。其 SSR 使用 AsyncLocalStorage 维护请求隔离，迁入 Cloudflare 时应验证当前运行时配置。Next-intl 的 ICU 参数声明生成说明则证明保留字面量可补足 JSON 类型限制；本项目使用独立 use-intl + Vinext，不能直接假设其 Next 插件可原样安装。

小范围比较的合格样例应包含：一个认证页面、一个动态计数、一个富文本链接、一个客户端对话框、一个异步邮件模板；对比真实输出块、消息体积、参数类型诊断及服务器并发语言隔离。现有 t API 是主流有效模式，用户提出的符号可追溯要求则更契合生成式接口。是否迁移依赖由这些实际差异决定。

本次查阅官方来源：

- [use-intl README 与已安装类型定义](../../../node_modules/use-intl/README.md)。
- [next-intl：TypeScript augmentation / Type-safe arguments](https://next-intl.dev/docs/workflows/typescript)。
- [Paraglide：Architecture](https://inlang.com/m/gerre34r/library-inlang-paraglideJs/architecture)、[Compiler Options](https://inlang.com/m/gerre34r/library-inlang-paraglideJs/compiler-options)、[Server Side Rendering](https://inlang.com/m/gerre34r/library-inlang-paraglideJs/server-side-rendering)。
- [Lingui：Introduction](https://lingui.dev/introduction)、[Dynamic Loading of Message Catalogs](https://lingui.dev/guides/dynamic-loading-catalogs)。

## 本次验证记录

真实执行：

```sh
pnpm exec vitest run --config vitest.unit.config.ts src/i18n src/utils/format-date.test.ts src/utils/i18n-metadata.test.ts src/lib/email/outbound/templates.test.ts
```

结果：22 个文件，21 个通过、1 个失败；260 项中 254 通过、4 跳过、2 失败。失败均为 client-namespaces.test.ts 指出的 marketing/auth 缺 `Errors`。没有改代码消除发现，也未把此结果描述为全仓测试通过。

另外通过安装依赖 esbuild 在内存打包并直接执行现有语言解析、金额函数，复现上述输入；消息体积读取真实目录和 scope，仅做 JSON/gzip 测量，无构建输出。未新增测试框架或持久扫描工具。目录结构与 ICU 等检查通过不等价于译文质量和浏览器体验全部通过。

按仓库要求执行 `pnpx fallow audit`，exit 1。工具选择相对 origin/feat/project-setup 合并基点的 3,940 个变更文件，报告 dead code 113 项、complexity 583 项、duplication 94 组、diff risk 152 项。这是共享工作区的大范围结果，未隔离归因到本次文档或 i18n，本次不修复无关问题；不能将其描述为审查通过。
