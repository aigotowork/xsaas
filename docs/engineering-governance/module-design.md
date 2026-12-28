---
schema: document
status: active
description: 契约先行的目录模块、文件职责、语义命名与应用组合方案
---

# 公开模块入口与导入约束设计

> [文档地图](../README.md) · [领域入口](README.md)

用户已明确设计方向：**契约先行、逻辑模块以目录表达职责、公开内容统一经 index、需要实例时用工厂并由应用组合**。纯工具函数也是逻辑模块，经 index 暴露具名函数即可；是否实例化由实际依赖、配置与状态决定，不设置“所有模块必须有工厂”的统一检查。页面、浏览器组件、hook 与设计系统不强制使用 index，本方案保留其语义和框架结构。

存储实现与业务策略已按职责隔离：当前路径是 `packages/saas-server/src/modules/<domain>/repository/`，Service 依赖唯一的领域存储契约，composition选择实现及生命周期。原 `src/repo` 推广及其定向验收由[Repo设计](../data/repository-contracts.md)和[推广任务](../../.controller/engineering-governance/tasks/repository-rollout.md)拥有；多应用迁移随后调整物理路径，没有要求重新实施一遍Repo。

本文保留设计原则和起始取舍；设计研究见[设计任务](../../.controller/engineering-governance/tasks/module-design.md)，当前领域接口从[modules](../../packages/saas-server/src/modules/AGENTS.md)进入，具体选择及作用域从[composition](../../packages/saas-server/src/composition/README.md)进入。[多应用产品迁移](../development/application-composition/migration-plan.md#已确认的验收拆分2026-11-12)和[Library改进](../development/application-composition/library-read-resilience.md)已在声明的本地范围接收；原十三领域的契约、真实消费者、应用选择及调用内资源目标也已由[总体接收](../../.controller/service-architecture/delivery.md#总体接收2026-11-12)核销，逐域源码、行为证据及未验条件归相应覆盖Task。历史治理试点的状态不代替这些后续结果，也不代表完整依赖图或任意配置已获证明；精确静态能力由[架构治理](architecture.md)拥有。

原讨论收敛了“多种文件均可作为公开入口”的选择：**逻辑模块的外部消费统一经过该模块 `index.ts`，公开类型也从 index 显式导出；contracts/factory/service 等是内部组织位置。公开能力必须有明确契约，不能将私有或未经约定的实现顺手暴露。**有独立运行环境或调用权限的能力，可以建成有自身 index 的真实子模块，而不是任意开放深层文件。Notifications当前已有Service、Repo、access/clock注入及请求组合，不能继续从早期“仅公开边界试点”推导尚未实现工厂。

范围需要区分：本页定义逻辑模块的契约与文件职责；[应用层 API](module-design/application-api.md)说明 oRPC/schema/handler 的组织；[渐进结构](module-design/progressive-structure.md)说明从语义文件到子模块的演化条件及复杂度 warning。应用层不机械套用工具模块模板，小模块不因角色数量而拆出多套目录。

## 1. 要解决的具体问题

模块边界应让人和 Agent 能回答：能力属于谁、从哪里调用、允许谁调用、哪些内容可改而不影响调用者。它至少要约束四件不同的事：

| 问题 | 需要的设计 | 仅靠什么不够 |
| --- | --- | --- |
| 业务实现散落，新增逻辑找不到归属 | 领域职责、数据/规则拥有者及目录映射 | 统一文件后缀 |
| 调用者依赖另一模块的存储和私有 helper | 明确提供给外部的能力与结果 | 给目录加 `internal` 名字 |
| 浏览器、普通用户、管理员和后台任务混用入口 | 运行环境、可信前提和允许消费者 | 统一从 `index.ts` 导入 |
| 改内部文件导致多处调用方一起改 | 稳定的具名操作、输入/结果和失败语义 | 给每个实现复制一份 interface |

目录组织、公开 API、导入限制和授权分别承担不同责任。公开入口能够缩小调用面，不能证明请求已授权、结果无敏感字段或 SQL 成本有界。

## 2. 方案起始源码依据

以下保留2026-11-02设计起点，链接已随目录迁移定位；“默认实例待分离”等判断只描述当时源码，不能当成当前待办。当前支持见本页开头的领域、composition和接收入口。此表不是全仓依赖图、完整循环检测或各领域正确性审计。

| 起始事实 | 原生证据与真实调用者 | 对原方案的影响 |
| --- | --- | --- |
| Billing 已有带 `server-only` 的根入口和组合工厂 | [index](../../packages/saas-server/src/modules/billing/index.ts)、[client](../../packages/saas-server/src/modules/billing/README.md)、[原生说明](../../packages/saas-server/src/modules/billing/README.md) | 已有工厂可参考；其中默认实例、隐式配置/认证读取和 admin 组合仍需分离到恰当层次，不能宣称已满足新方案 |
| Billing 根 client 同时聚合用户、可信 usage 与 admin 能力；client 导入 admin wrappers，wrappers 又导入 Billing 子能力 | [client](../../packages/saas-server/src/modules/billing/README.md)、[admin mutations](../../packages/saas-server/src/modules/administration/billing/mutations.ts)、[admin workspaces](../../packages/saas-server/src/modules/administration/billing/workspaces.ts) | 需要区分调用角色与组合位置；目录图的往返不等于已证明文件级运行时循环 |
| 跨 Billing 子目录调用包含有意义的领域协作 | [Promotion rewards](../../packages/saas-server/src/modules/promotion/rewards/service.ts)调用 source fulfillment；[Teams invite](../../packages/saas-server/src/modules/teams/README.md)读取 workspace limits；[请求 schema](../../packages/saas-server/src/modules/api/schemas/billing-platform.schema.ts)复用纯 schema | 不能将所有 deep import 一概判错，先确定哪些是正式子能力入口 |
| Notifications 根入口汇集收件箱、管理发布、反馈专用 publisher 和清理 | [index](../../packages/saas-server/src/modules/notifications/index.ts)、[页面](../../packages/saas-client/src/features/notifications/notifications-screen.tsx)、[admin adapter](../../packages/saas-server/src/runtime/http/admin/routes/notifications.ts)、[Feedback](../../packages/saas-server/src/modules/feedback/contact.ts)、[scheduler](../../packages/saas-server/src/modules/scheduler/worker.ts) | 是有真实消费者、权限差异明确的首个试点候选 |
| Notifications inbox 为取共享 guard/解析/cursor helper 导入 service | [inbox](../../packages/saas-server/src/modules/notifications/inbox.ts)、[service](../../packages/saas-server/src/modules/notifications/service.ts) | 只拆根 barrel 不能得到清楚的传递依赖；内部职责也需要随试点整理 |
| External Resources 已区分纯计算与服务器数据供应 | [resolve](../../packages/saas-server/src/modules/external-resources/resolve.ts)、[server](../../packages/saas-server/src/modules/external-resources/README.md)、[contracts](../../packages/saas-server/src/modules/external-resources/contracts.ts)、[消费者](../../packages/saas-admin/src/features/_components/console/external-resource-shortcuts.tsx) | 是现状证据，不将既有直达文件路径延续为新规范；未来先确定纯模块与应用 adapter 的归属，再选 index；其 contracts 仍有 Billing type-only 耦合 |
| Config 已区分 source/server/public/resolve；public 是安全投影而不是获取服务端配置的万能入口 | [Config 说明](../../apps/starter/config/README.md)、[public](../../apps/starter/config/public.ts)、[server](../../apps/starter/config/server.ts) | 入口角色要由声明与依赖确定，不能看到 `public.ts` 就自动认定适合任何浏览器调用 |
| 设计系统明确按具体组件导入；SDK 则有物理包 exports | [基础组件职责](../../packages/ui/src/components/AGENTS.md)、[SDK package](../../apps/starter/clients/sdk/package.json)、[生成链](../../packages/README.md) | 浏览器/设计系统暂不纳入目录工厂约定；现有远程生成包边界独立维护 |
| 应用只有一个开放的 `@/*` alias | [tsconfig](../../tsconfig.json) | alias 改善定位，不提供可见性限制；换成 `@modules/*` 也不会自动封装 |

这些观察解释原方案的动因，不能从历史文字恢复默认实例迁移或工具研究。原入口设计摩擦保留在[Billing](../../packages/saas-server/src/modules/billing/.inbox/module-entry-design.feedback.md)和[Notifications](../../packages/saas-server/src/modules/notifications/.inbox/module-entry-design.feedback.md)，具体问题须与当前源码和已接收结果核对后处理。

## 3. 三种结构方案与推荐选择

| 方案 | 收益 | 代价与适用条件 | 当前判断 |
| --- | --- | --- | --- |
| A. 保留技术根目录，在已有领域目录明确拥有者、入口和依赖方向 | 可沿用 App Router、schema、迁移、生成器和现有领域实现；先处理真实耦合 | 逻辑领域可能跨多个路径，必须同时记录职责和代码角色 | **推荐作为当前目标** |
| B. 将业务整体迁入 `src/modules/<domain>/`，领域内再分 UI、服务和存储 | 大领域的功能变更更集中，物理目录更直接表达所有权 | 需要同步调整路由适配、schema/测试自动发现、生成器和大量 imports；移动不自动修复依赖 | 当多个领域持续出现跨目录同步变更，且试点证明集中更省成本时再选 |
| C. 每个领域拆为 workspace package，以 package exports 暴露入口 | 适合独立消费、发布、版本和构建边界 | 引入包构建、声明输出、条件 exports、开发时解析与 RSC/Worker 适配成本；包内仍可能混乱 | 保留给真实分发/复用边界；SDK/CLI 已属于这类 |

A 仍然是按领域设计：`billing`、`notifications` 等业务主体拥有能力和规则，避免把业务统一堆进全局 `services/`、`models/` 或 `utils/`。选择 A 是减少迁移成本，目标仍是明确封装，不将散落视为永久合理。

## 4. 模块粒度、拥有者与契约层次

### 哪些目录算模块

- **领域模块**：拥有一组内聚的业务事实、规则和对外能力，例如 Billing、Notifications。选定的模块目录以 index 定义公开边界。
- **公开子模块**：可被其他模块独立消费、具有明确结果和可信前提，例如 Billing 的 source grant。以自己的目录、contract 和 index 暴露，不需要物理包或独立部署。
- **私有分组**：为了组织实现而建的 `internal/`、分页、存储、选择器等。外部不能因为它有 export 就依赖它，不自动配套 index 或 service interface。
- **平台能力**：Config、i18n、认证上下文、D1/KV 等。按实际职责提供入口，不能把整个 `lib`、`utils`、`hooks` 当成纯净共享层。
- **展示与交付适配**：App Router、actions、REST/MCP adapters、领域组件。它们组合领域能力；设计系统基础组件只接收展示数据、文案与回调。

“目录是模块隔离单位”适用于明确承担公共能力的目录；命名空间容器和模块内私有分组不必各造一套 contract/工厂。若外部需要消费某个私有分组，应由父模块 index 暴露必要能力，或将它正式提升为子模块；不能继续 deep import。一个模块可以内部组织多个目录，父目录关系不自动授予访问子模块私有实现的权限。

一个逻辑领域可以拥有多个物理路径。例如 Notifications 的服务在 `packages/saas-server/src/modules/notifications/`，其请求校验在 `packages/saas-server/src/modules/communications/schemas/notification.schema.ts`，表声明在 `packages/saas-server/src/modules/notifications/storage/notification-schema.ts`，admin operation 在 `packages/saas-server/src/contracts/admin/notifications.ts`。这些路径不应被误判为四个互相独立的业务领域；但其中的协议、持久化和服务仍有不同依赖角色。

`packages/saas-server/src/modules/administration/billing/` 应按 Billing 的管理适配理解，`admin-principal` 则是共享管理员认证能力；不能将整个 `admin/` 当成一个万能业务领域，或用“同属 Billing”放开 core 反向依赖管理适配。

### 哪一层需要什么 contract

| 边界 | 权威声明与语义 | 是否需要额外抽象 |
| --- | --- | --- |
| 小型纯模块 | contracts 提供参数/结果和行为约定，原生具名函数保持明确签名，index 公开必要内容 | 消费者可从公开集合与契约理解能力；不要求空工厂或给每个函数复制同名 interface |
| 同进程领域服务 | contracts 声明提供方的 client、命令/结果、错误、授权前提及副作用 | 工厂显式返回 client 接口；函数/闭包实现，不需要 class |
| 服务所需的外部能力 | contracts 声明 required dependencies/port，明确要求的效果、失败与生命周期 | 工厂参数接收实现；依赖自有稳定的纯函数和标准库无需逐一注入 |
| 组件与父级 | Props、事件/回调、状态与可序列化数据 | 保持原生组件接口，不额外建立 RPC |
| 浏览器到服务端 | 服务端入口与安全 DTO；action/HTTP 边界的输入验证、身份和授权 | 普通 TS 类型不会验证不可信输入；不能将 service 直接装入浏览器 |
| REST/MCP/外部分发 | 现有 oRPC/Zod operation → OpenAPI → SDK/CLI，以及独立 public/admin policy | 沿用现有生成链；同进程调用无需绕一遍 HTTP |

这里的“模块公开”表示应用内部允许消费；`packages/saas-server/src/contracts/public/` 的 public 表示外部公共 API，二者不是同一集合。一个后台专用能力可以是内部公开入口，同时永远不进入 REST/MCP。

有意义的跨模块契约应让调用者找到：职责与拥有者、操作及输入/结果、错误/缺失语义、身份与资源归属要求、副作用和幂等/并发语义、单位/时间/边界、适用运行环境。只记录实际相关项；精确字段留在原生声明，不在治理文档复制完整类型。

**设计约束先于文件检查。**先明确模块要提供的操作、拥有的数据/规则、所需依赖和内外关系，再实现；新增公开能力同步修改原生契约、必要语义与 index。不能先写任意实现、再通过自动导出或推导全部内部结构将其变成契约。“基于接口”包括原生函数签名、client interface、命令/结果、必要纯值/schema 的声明；不要求每个函数再配同名 interface 或引入 class。

目标是：其他模块通过 **index 的公开集合 + contracts 的语义声明 + 必要 schema** 就能判断如何协作，通常无需读实现。API 的签名、约束、错误和可信前提应在这个层次可发现；只写一个 `export { someFunction }` 再要求消费者进 service 猜行为，尚未达到目标。这里允许读 contracts 是设计资料访问，不代表源码可以绕过 index 直接导入它。

### 三类文件的职责

统一使用仓库已有的 `contracts.ts` 命名，不并存同职责的 `contract.ts`。角色约定如下：

| 文件 | 允许的内容 | 不应放入的内容 |
| --- | --- | --- |
| `index.ts` | 按职责分组的具名 import/re-export、`export type`、必要说明；它是公开集合 | interface/type/const 的本地声明、函数/工厂实现、包装调用、实例化、注册、I/O 和副作用 import |
| `contracts.ts` | interface/type、client 和依赖协议、公开输入/结果、稳定公共常量/字面量、错误码/失败结构及行为约定 | 业务算法、方法体、创建 client、读取配置/身份/数据库、发请求、当前时间、随机值与副作用 |
| 其他实现文件 | 按 contracts 实现行为；内部 helper/类型保持局部；需要实例时由 factory 组装 | 绕过契约扩张公开 API、反向导入应用实例、把其他模块私有实现当作依赖 |
| `*.schema.ts` 等具名契约补充 | 明确职责的运行时校验或数据结构声明；需要公开时经 index 导出 | 为去重而维护另一套与原生 schema 不一致的同义类型，或在 schema 构建时加载服务 I/O |

index 可直接 `export { createXClient } from "./factory"`；分组导入后再具名导出也可以，但不在 index 创建新的分组对象。`import "server-only"` 是运行时标记，也移到真正的服务端 factory/实现中；它不是 index 业务代码的例外。聚合入口的服务端可达性需要依赖分析与框架构建验证，现有只看直接标记的规则尚不能证明该传递边界。

公共 const 是运行时值，不能因为放在 contracts 就把它当成 TypeScript 类型擦除。允许的是确定的协议值，例如状态集合、单位、约束上限和稳定错误码；`const currentUser = getCurrentUser()` 仍然是实现。复杂默认值构造、Error 实例创建或错误翻译/映射放实现文件，公开错误码与失败结构留在 contracts。按仓库约定用函数和对象表达，无需新增 Error 子类。

schema 是契约的一种运行时表达，调用 Zod 等 builder 的定义放 `*.schema.ts`；数据形状由既有 schema 拥有时，通过类型推导复用，不再手写一份 interface 重复字段。contracts 可以通过已擦除的类型引用描述这些输入/结果；不能让 schema 反向引用业务 service。现有 `src/schemas/` 的归属、校验 helper 和自动发现仍按原规范，本轮不迁移它们。

### contracts 定义边界，工厂实现组合

contracts 主要描述两侧：**provided API**（模块提供什么）和 **required dependencies**（模块需要什么）。内部算法、局部 helper、存储行与私有对象不需要全部登记到公共契约。当前仓库采用函数式 TypeScript；用户所说的“类/公共方法”可对应为 client interface、具名操作和闭包状态。

模块确需实例时，工厂采用 `createXClient({ ...dependencies }): XClient`。外部 I/O、业务协作、配置来源、时钟等影响实例行为的依赖显式传入；必要依赖不通过 `?? globalService`、默认 env 或应用实例隐式补齐。工厂可以组合自有内部对象，但不替应用选择并创建另一个业务模块的全局 client。是否需要实例是设计判断，后续检查不以缺少 create 函数判定模块不合格。

下面仅说明结构，操作与类型不是新增的产品契约：

```ts
// contracts.ts
export interface MessageInput {
  recipientId: string;
  body: string;
  requestKey: string;
}

export interface MessageReceipt {
  messageId: string;
}

export interface MessageDelivery {
  send(input: MessageInput): Promise<MessageReceipt>;
}

export interface MessengerDependencies {
  delivery: MessageDelivery;
}

export interface MessengerClient {
  send(input: MessageInput): Promise<MessageReceipt>;
}

// factory.ts
import type {
  MessengerClient, MessengerDependencies,
} from "./contracts";

export function createMessengerClient({
  delivery,
}: MessengerDependencies): MessengerClient {
  return {
    send(input) {
      return delivery.send(input);
    },
  };
}

// index.ts
export { createMessengerClient } from "./factory";
export type {
  MessageInput, MessageReceipt, MessengerClient,
  MessengerDependencies,
} from "./contracts";
```

示例中 factory 的委托用于说明依赖方向；实际模块应拥有真实用例与规则，不为每个单函数自动包一层 client。公开接口由 contracts 拥有，factory 的返回类型明确写出，避免仅依赖 `ReturnType<typeof factory>` 让实现的内部扩展意外变成公共契约。调用者从 index 导入公开类型，模块内部直接引用自己的 contracts。

显式接口不会在运行时删除对象上的额外方法或字段。client 只组装契约约定的方法，私有状态保留在闭包/内部实现；公开 DTO 显式投影，远程边界继续用原生 output schema 校验。返回类型通过不等于已经证明私有运行时字段无法泄露，这部分需要实际调用与边界验证。

依赖类型以最小能力为边界，避免传入整个 `AppServices`、完整 env 或任意 `Record<string, unknown>`。若另一模块已有语义相符的正式契约，可以通过它的 index 复用或选择必要能力；需要映射供应商概念、隔离业务语义或打破环时，由消费方拥有所需 port。仅把具体数据库 client 作为参数传入，实现的是构造依赖显式化，尚未隔离领域策略对 ORM 的依赖；是否增加存储 port 取决于真实边界。

### 应用组合与实例作用域

应用层选择 provider、构造 adapter、调用各模块工厂，再把所需 client 交给页面、任务或其他模块。模块实现不能反向导入应用组装好的实例。下面路径是组合位置示意，尚未创建：

```ts
// src/composition/messenger.ts：应用选择实例和作用域
import { createDeliveryClient } from "@/lib/delivery";
import type { DeliveryDependencies } from "@/lib/delivery";
import { createMessengerClient } from "@/lib/messenger";

export function createApplicationMessenger(
  dependencies: DeliveryDependencies,
) {
  const delivery = createDeliveryClient(dependencies);
  return createMessengerClient({ delivery });
}
```

应用边缘把实际 adapter 传入；业务模块之间只获得自己声明所需的能力。多个模块的装配按依赖关系进行，不建立一个所有地方都可查询的 service locator，也不让统一全量 services barrel 提前加载所有领域。具体请求、queue 或 scheduler 的组合点可以保持局部；不要求每个操作都从最外层手工重复装配整个应用。

| 实例依赖 | 建议作用域 | 应用层共享条件 |
| --- | --- | --- |
| 无状态、无请求上下文的算法/格式转换 | 直接函数或纯配置 client | 可复用稳定实例，不为实例化而实例化 |
| 只有稳定配置与可共享 provider 的 client | Worker isolate/进程，或更窄范围 | 依赖本身允许共享；创建无 I/O，不含当前用户/租户或请求状态 |
| 当前身份、租户、request headers、D1 session 或 request cache | 请求；任务上下文则按任务 | 在对应上下文创建/获取，不保存到跨请求全局 |
| 需要打开/关闭的资源或后台 executor | 明确的资源/任务生命周期 | 谁创建、谁借用、谁释放写入契约；仅拥有资源的模块负责销毁 |

Cloudflare Worker 的模块级实例由 isolate 复用，不是全部署单例，更不能作为持久状态。现有 [getDB](../../packages/saas-cloudflare/src/database/index.ts)按 React 请求缓存 D1 session；不得在应用模块加载时调用它，再将该 session 永久捕获。普通 HTTP/API/MCP 与 queue/scheduled 的上下文不同，组合点必须采用各自可用的依赖，不能假设都有 RSC 请求作用域。

默认工厂只做同步、低成本且无外部副作用的组装，不在 import 时查库、发网络请求或捕获 `Date.now()` 作为永久当前时间。确有异步初始化需求时显式设计 async factory/初始化与失败语义；授权状态在需要时重新验证，不能因 client 已创建就永久信任。工厂只让实例创建权归应用，是否复用由应用依据生命周期决定。

## 5. 目录与公开入口约定

推荐目标结构如下，表示职责分工，不要求创建所有目录：

```text
src/
  app/[locale]/...             页面、路由和局部交互适配
  actions/...                  已有跨页面 action 边界
  api/...  mcp/...             远程协议运行时适配
  contracts/public|admin/...   远程 operation 声明与各自 policy
  schemas/...                 既有请求/form 校验与自动发现入口
  lib/<domain>/               领域能力、公开入口及私有实现
  components/<subject>/       需要跨页面复用的领域展示
  design-system/...           领域独立的视觉基础
  config/...  i18n/...        明确的跨切能力
  db/...                      D1 schema、迁移与底层接入
```

### 一个模块一个公开 index

```text
src/lib/<module>/
  index.ts          唯一公开入口：factory、公开类型及必要纯值
  contracts.ts      client、依赖、命令/结果与公开语义
  factory.ts        组装私有实现，返回明确的 client interface
  internal/         复杂后再按实际职责分组，小模块可直接就近放实现
```

index 显式具名导出，类型使用 `export type`；不默认 export-all。跨模块的值、类型、重导出与 literal dynamic import 都从正式 index 进入：

```ts
// 外部消费者
import { createMessengerClient } from "@/lib/messenger";
import type { MessengerClient } from "@/lib/messenger";

// 模块内部
import type { MessengerClient } from "./contracts";
```

外部不能直达 `/contracts`、`/factory`、`/service` 或 `/internal/*`，即使对应文件因模块内复用而有 export。内部实现不回引自己的 index，以免形成聚合依赖环；同一个逻辑领域的兄弟子模块也只能经各自正式 index 协作。index 只定义公开面，不执行实例化、外部 I/O 或应用注册。

| 模块类别 | 入口/实例约定 | 适用边界 |
| --- | --- | --- |
| 有外部依赖、可变配置或状态的工具/服务 | index 导出 `createXClient` 与必要契约，应用调用工厂 | 模块不默认导出全局 client，不隐式取应用资源 |
| 完全无外部依赖的纯工具 | index 导出有明确契约的纯函数，必要类型放 contracts | 无需工厂；例如 `chunk` 不需要变成 `createChunkClient()` |
| 纯契约/运行时校验能力 | 独立纯目录模块以自己的 index 导出类型、稳定词汇或 schema | 与 server runtime 分开，复用既有原生定义而不复制 schema |
| 有不同权限或加载成本的真实子能力 | `<module>/<capability>/index.ts` | 独立契约和消费者；父模块不自动聚合所有子能力 |
| 页面、浏览器组件/hook/设计系统 | 不强制 index；保留语义文件名与框架入口 | 不把目录模块/工厂模式机械套入 React；浏览器可复用的纯逻辑目录仍可采用逻辑模块规范 |
| 现有远程 SDK/CLI packages | 沿用 package exports 与生成链 | 工具模块不要求物理包；真实分发边界继续维护 |

### 单入口与运行环境

一个 index 不应同时导出浏览器需要的运行时 schema 和服务端工厂，再依赖 tree shaking 恰好去掉服务端内容。纯类型从服务端 index 经 `import type` 引用可在编译时擦除，但还需验证实际工具链；带运行时值的 schema 不能用此办法解决。

先避免把应用 adapter 装入工具模块入口；若仍有真实的纯运行时契约消费者与服务端消费者冲突，再选择隔离纯契约模块、延迟装配等最小方案。运行环境差异是需要分析的信号，不自动要求每种角色各建子模块。纯值的权威声明只有一份；服务端标记放真正的实现文件，纯模块不能经 index 装载服务 I/O。浏览器结构暂缓不代表可让纯 oRPC 声明反向加载服务端工厂。

维护任务只需要 cleanup 时，需要核对根 index 的实际依赖和延迟加载成本，而不是仅看到多个导出就判定必须拆模块。admin、inbox、maintenance 可以在同一模块有各自契约与实现；权限仍由相关操作的 guard/可信前提保证。只有实际加载、独立消费、生命周期或依赖约束需要单独边界时才考虑子模块；仅给返回对象做类型裁剪也不能证明未创建或未装入其他能力。

### 命名与私有结构

领域/目录以业务主体命名，普通新目录使用 lowercase-with-dashes。文件优先沿用所属模块的既有模式；`contracts.ts`、`*.schema.ts`、`*.test.ts`、`*.adapter.ts` 只标识真实职责。小模块保持浅层；私有代码随职责增长再按能力分组，不预建空的 service/repository/interfaces 层。

目录增长时按本仓约定整理，先考虑命名、文件职责和私有分组；十个文件等数量信号不自动转成“必须拆为十个模块”。用户已明确按复杂度渐进演化，文件数不能证明封装。保留 App Router 特殊文件、`[locale]`、路由组、catch-all、生成代码及已有合法 hook 命名。`unicorn/filename-case` 只检查文件 basename，不是目录规则；命名检查后续应限定对象和例外，不能先全仓自动改名。

### 二级文件名：业务主体 + 职责

后缀帮助读者预测文件内容，不代表每个模块都必须创建对应层。以下是命名语义建议，尚未作为全仓文件名白名单：

| 文件形式 | 表达的职责 | 需要避免的混排 |
| --- | --- | --- |
| `contracts.ts`；复杂后按真实子能力拆 `publication.contracts.ts` | 提供/所需协议、命令、结果、常量和错误定义 | 全局 types 杂物堆，或掺入查询、默认实例 |
| `<subject>.schema.ts` | 输入/输出/配置/持久化结构的原生 schema 与验证约束 | 在文件名未说明的情况下混用网络 DTO、业务实体和 ORM 行 |
| `factory.ts` 或 `<subject>.factory.ts` | 创建确需实例的 client，组装注入依赖和内部对象 | 在工厂中偷取应用单例，或 import 时创建实例 |
| `<subject>.adapter.ts` | 将 provider、存储机制或其他领域契约适配为本模块所需能力 | 在 adapter 中重写领域规则；只有转发却没有适配意义的包装 |
| `<subject>.mapper.ts` | 在已定义的存储、领域、DTO 表达间做明确映射/安全投影 | 同时查库、发请求、授权或决定业务资格 |
| `<subject>.rules.ts` | 领域判定、排序、限额等纯业务规则 | I/O、页面交互和供应商调用；不为每个布尔表达式新建文件 |
| `<subject>.query.ts` | 实际读取、过滤、分页和读投影 | 隐式写入或把多个无关领域查询集中到万能 query 文件 |
| `<subject>.service.ts` | 已有明确用例的执行/编排 | 把所有 helpers、类型、配置、CRUD 无差别装进 service |
| `<subject>.errors.ts` | 确需独立的错误实例构造或外部错误到领域错误的映射 | 再定义一套与 contracts 不同的错误码、掩盖可恢复失败 |
| `<subject>.test.ts` / `.spec.ts` | 本项目既有测试角色 | 新增一套只为命名整齐的测试机制 |

默认先使用核心角色 `index.ts`、`contracts.ts`、必要的 `.schema.ts` 与实现；其余后缀只在文件确有该职责、拆分能减少理解成本时采用。只有一个主体的目录用 `factory.ts`、`rules.ts` 已足够；同一目录含多个小主体时用 `recipient.rules.ts` 等二级文件名。多个稳定主体各自增长后按主体分目录，避免无限堆叠后缀或一条实现一个文件。

同一主体确有多个 schema 角色时，可用 `contact.input.schema.ts`、`contact.output.schema.ts`、`contact.storage.schema.ts` 区分；它们不要求同时存在。schema 之间只在语义确实相同时复用字段，不能因为结构相似就合并边界。数据库 schema、迁移文件和生成产物继续服从现有工具规范，不为统一后缀重命名。

看不出职责的 `helpers.ts`、`common.ts`、`types.ts`、`manager.ts` 应优先改为业务主体和用途；私有小 helper 就近内联仍然合理。治理的重点是命名与内容相符、边界可解释，而不是要求所有实现都有一个预设后缀。页面使用 `page.tsx`、layout、screen 或组件的原生语义，不加入逻辑模块 index 命名门控。

## 6. 依赖方向与模块协作

下面是目标角色关系，实线表示源码依赖；应用组合的虚线表示注入。图中的模块边界不等同于进程边界。

```mermaid
flowchart TD
  Delivery["页面 / action / REST / MCP / task adapter"] -->|"按作用域获取 client"| Composition["应用组合点"]
  Composition -->|import| Offered["模块 index / factory"]
  Offered -->|import| Policy["用例与领域规则"]
  Policy -->|import| Port["所需能力 contract / port"]
  Adapter["存储 / Provider / 跨域 adapter"] -->|implements| Port
  Adapter -->|import| Provider["D1 / KV / 外部 SDK / 他域公开能力"]
  Composition -->|import| Adapter
  Composition -. "供应实现" .-> Policy
  UI["领域 UI adapter"] -->|import| DS["具体基础组件"]
```

| 调用方 | 可以依赖 | 应拒绝 |
| --- | --- | --- |
| 同一模块的实现 | 本模块私有实现与已声明外部能力，遵循模块内部层次 | 内部实现回引自身公开聚合入口，借 facade 形成循环 |
| 另一领域的用例/服务 | 注入的所需 client 能力；类型、纯算法经对方 index | 对方 contracts/factory/store 等深层文件、私有 selector、裸表写入或应用全局实例 |
| 服务端页面/action/transport | 应用组装的适当 client、安全 DTO 和已有 guard；局部作用域可在此组装 | 重写领域规则、调用仅可信后台可用的能力、从页面导出逻辑供 core 回引 |
| 浏览器入口 | 浏览器安全模块、DTO、具体组件、合法 Server Function 远程引用 | 沿运行时依赖装入 db/Cloudflare/server-only 或敏感配置 |
| 基础组件 | 通用展示能力、文案和调用者提供的 callbacks | 领域状态、领域 DTO 耦合、服务、action 和权限决策 |
| 纯契约/schema | 经正式 index 提供的纯词汇、契约类型和必要校验能力 | 运行时 auth、DB、请求状态、框架 server API |
| 应用组合点 | 模块 index 暴露的工厂、依赖类型与正式 adapter 能力 | 以“组合”为由导入模块私有文件、执行领域规则或建立全局 service locator |

目录模块以自己的 contract 描述所需外部能力，应用组合处创建依赖 client 并注入。跨模块业务用例优先调用注入的 client；标准库、稳定纯函数、静态 schema 和类型可以经正式 index 导入，无需都转成注入参数。现有 [BillingAdapters](../../packages/saas-server/src/modules/billing/access/contracts.ts) 由应用 `server/billing.ts` 选择，相关工厂在当前 invocation 接收 db/instant；领域不查询应用全局服务。实际消费者与未完成接收见[服务端与数据](../development/application-composition/server-and-data.md)。

模块工厂拥有内部对象的组装，应用拥有外部实现的选择、跨模块装配与实例作用域。依赖构造所需输入必须可发现，不能将整个应用传入再由模块任意查找服务；也不为统一模式引入 DI 容器。

可选能力必须在真实入口和底层原生调用上成立。当前身份 full/password-session 复用同一个 Better Auth/storage，full 依赖合同要求原子 Promotion producer，未装分支拒绝注册/验证而不注入 no-op。canonical password/Team selection 子声明由完整 root 重新组合，Team caller 与完整服务复用一份可见性规则。Example 自有业务只依赖窄 Team/Content/identity 能力；选装、持久化与失败回归仍需中央实际接收。

实际闭包还包含类型引用和动态载入。此次应用修正将原生 session 读取/工作区选择与完整 bearer purge 生命周期分开，完整 Account/Team/scheduler 消费者仍安装真实失效能力；locale 复用纯 AccountAccess/AccountProfile 合同，密码错误核心与完整注册/proof 映射分别拥有。纯订阅计划值形状不依赖安装商业目录，Example 保留基座历史的 `free` 词汇。Admin 壳由应用供给 labels/messages/aliases，不能从通用 selection 强装用户管理入口。上述是已落盘的具体子能力边界，不授权任意绕过其他模块入口；真实消费者、原保证、源码图正负控制和未完成运行接收见[服务端与数据](../development/application-composition/server-and-data.md#7-应用配置的唯一拥有者)。

跨领域流程优先明确单向主导方；若 A 与 B 相互驱动，考虑将编排放到真实流程拥有者，或通过消费方 port 反转具体依赖。不能为了消除图中的环，把两个不同领域的模型塞进 `shared`，也不能默认改成异步事件。

共享 D1 不表示共享业务所有权。领域写入应通过拥有者服务；跨领域 join/读模型需要显式声明投影、来源与用途。模块拥有表声明，应用 `db/schema.ts` 组合声明并拥有自身历史；固定迁移原字节继承，后续仍走原生生成和完整 tripwire，不借目录重构迁表或重排历史，也不将所有跨表读取机械判错。

公开入口的权限约定属于契约：普通用户/管理员服务应在正确边界执行当前身份与资源授权；可信 worker/source 能力则要求原始持久化执行证据。`server-only`、admin 文件名和 import 白名单都不是运行时授权，仍需[安全治理](security.md)中的跨主体与失败路径验证。

## 7. 建议试点：Notifications

本节保留原Notifications试点选择及示意。当前Service、Repo和四类消费者已实现，见[模块说明](../../packages/saas-server/src/modules/notifications/README.md)；下面不是待创建目录清单。用户指出模块规模不足以支持每个角色再配一套index/contracts/factory；该纠正继续有效，不按角色机械拆分。

下面是角色示意，未写入源码，不要求创建所有文件。复用现有实现文件，只补必要的契约和组装位置：

```text
packages/saas-server/src/modules/notifications/
  index.ts             只聚合已约定的公开导出
  contracts.ts         inbox/admin/publisher/清理的契约，按职责分组
  factory.ts           确需实例时组装 client 或所需能力
  inbox.ts             当前用户收件箱实现
  service.ts           现有管理发布/原请求恢复实现
  retention.ts         现有有界清理实现
  rules.ts             纯领域规则
  store.ts             模块内存储实现
```

一个 contracts 可以声明 `NotificationInboxClient`、`NotificationAdminClient`、发布/清理能力及其所需依赖；是否用一个组合 client 或多个工厂，取决于实际装配需要，**都不要求形成独立目录模块**。保持小而内聚时共用 contracts；只有管理契约明显独立增长后再分 `admin.contracts.ts`，仍统一从根 index 导出。

外部协作预期为：

| 现有调用者 | 拟议入口 | 必须保留的契约 |
| --- | --- | --- |
| 通知页面、它的 server actions | 应用供应收件箱能力；公开声明和工厂经 `@xsaas/saas-server/modules/notifications/index.ts` | 只处理当前用户的收件箱和回执，不接收任意用户 ID 代替身份 |
| admin 页面/actions、admin REST adapter | 应用供应管理能力；公开声明和工厂经同一根入口 | 现有 live-admin 与 admin scope 要求、完整发布和原请求恢复语义 |
| `packages/saas-server/src/modules/feedback/` | 所需契约中接收 publisher 能力，应用通过根入口装配 | 固定来源、原始 contact/request 绑定与幂等；不是通用无鉴权发布器 |
| scheduler 的通知清理分支 | 应用任务组合保持 literal 动态加载，并从根入口获取约定能力 | 继续按保留期有界清理；实际加载图有问题时再调整装配，不预拆目录 |
| 模块实现与局部单元测试 | 模块内相关文件 | 依赖方向清楚，不回引自己的 index；不能把内部 export 当作公共 contract |

精确 client 方法沿用现有语义，先确认契约和依赖再决定迁移。Feedback 所需实例由应用供应，管理操作不会因此进入公共远程契约。角色最小能力的类型不等于权限沙箱；入口与运行时 guard 的分工需要写清楚。

当前 inbox 取 service 里的 access/cursor helper 可以先厘清为模块内职责，只有实际需要时拆私有文件；不必将 helper 提升为新公开模块。迁移时一起调整真实调用者、契约与应用组合；远程 operation 不变时，不人为改 operationId 或重写生成消费者。后续演化依据见[渐进结构与复杂度提醒](module-design/progressive-structure.md)。

## 8. Billing 的职责边界

Billing 比试点复杂，不能直接套 Notifications 的文件集合。应保留其 catalog、ledger、commerce、fulfillment 等真实子能力，进一步设计以下边界：

| 能力 | 目标调用者/设计问题 |
| --- | --- |
| 当前用户 summary/history/checkout | 面向用户或 machine adapter 的授权入口；不用同一个默认入口顺带装配 admin wrappers |
| 可信 usage | 已验证业务执行与恢复任务；明确 actor、execution、request-key 和原始目标契约 |
| source grant/reversal | Promotion 等可信来源；将目前 service/reversal 的正式提供能力收敛到语义入口，保留来源与重放约束 |
| catalog / schema / adapter types | 需要纯校验与扩展的消费者；采用正式纯模块的 index，运行时纯值不经过 server-only 工厂入口 |
| admin queries/mutations | Billing 管理适配拥有者；复用领域规则，core 不反向依赖管理组合 |

当前应用通过 `server/billing.ts` 的唯一安装输入选择能力，composition在本次用例传入db、instant及商业依赖；[服务端设计](../development/application-composition/server-and-data.md#7-应用配置的唯一拥有者)记录实际消费者。早期模块级 `billing = createBillingClient()` 的迁移动因不再是当前未完成项。后续修改仍须核对上述消费者、错误及可信前提，不能将全部子路径一律禁用或登记为永久公开入口。原设计摩擦保留在[拥有者反馈](../../packages/saas-server/src/modules/billing/.inbox/module-entry-design.feedback.md)。

## 9. 从方案派生检查

### 先有边界模型，再有工具配置

针对每个进入实施范围的模块，确认下表。原生导出拥有操作集合；README 解释语义，后续检查配置拥有可执行路径约束，不另建一套手工函数清单。

| 信息 | 用途 |
| --- | --- |
| 领域身份、拥有的源路径及代码角色 | 识别同模块内部、跨模块、交付适配和纯契约，避免只按顶层目录判断 |
| 正式入口与运行环境 | 规定外部允许消费的文件；不因目录内有 export 就自动公开 |
| 调用角色和允许消费者 | 表达 user/admin/trusted/maintenance 的来源约束；未识别的调用者不能默认获得可信入口 |
| 允许依赖与组合位置 | 检查方向与协作，区分组合/策略/adapter |
| 测试与生成代码的职责 | 局部测试可访问本模块实现；外部消费者测试默认走公开入口，特殊 fixture 接入要明确限定 |

优先用已有工具的原生配置表达这份模型。以下Fallow能力记录来自原设计阶段核对的3.38.1 CLI/schema，只说明当时的候选机制，不是当前实施计划。用户已确认[工具与产品分开接收](../development/application-composition/migration-plan.md#已确认的验收拆分2026-11-12)；工具无verdict及交付缺口独立保留，不据本节恢复解释器、原型或全程序证明研究，也不为产品迁移引入第二套分析引擎。

特别注意，Fallow 官方配置说明采用 first-match：具体入口/角色应先于宽泛路径匹配；未分区文件既可以导入任何区域，也可以被任何区域导入。试点必须覆盖所有可能导入目标模块的产品代码，或用经验证的默认外部区域约束未知消费者；只登记几个已知调用者不能证明默认拒绝。`coverage.requireAllFiles` 可发现未匹配文件，但默认关闭。区域覆盖、type-only、私有入口和框架边界都要通过实际合法/非法样例，CLI 暴露配置不等于本仓适配已完成。

需要跨工具复用同一边界时，才考虑小型共享配置；不先开发模块注册框架、平行 resolver 或自定义依赖图引擎。规则元数据的遗漏检查与业务归属设计是两件事：工具可以检查一个目标模块没有漏登记，却不能猜出新业务的正确领域。

### 检查分工与能力边界

| 检查 | 推荐承担者 | 实施时的边界 |
| --- | --- | --- |
| 已知危险直接边、操作契约运行时依赖、基础组件领域依赖 | 现有 Oxlint 规则 | 保持当前精确范围；不把它们宣称为完整模块封装 |
| 逻辑模块 index 只有导入/导出 | `project/module-index-exports-only`，当前仅 Notifications | 不允许本地声明、调用和副作用 import；只检查已确定的逻辑模块，应用 API 的 index 组装不在此范围 |
| contracts 只声明契约和确定公共值 | `project/module-contracts-declarations-only`，当前仅 Notifications | interface/type/字面量协议值与错误码合法；schema builder 放原生 schema 文件，未知调用不能只因 const 就认定纯净 |
| 公开能力有契约，client 不夹带私有方法 | 显式原生类型/返回类型 + 导出 review 与实际边界验证 | 原生接口匹配可检查，职责语义和运行时超集不能仅靠文件存在/TS 结构类型证明；不额外维护一份函数清单 |
| 跨拥有者进入私有实现、可信入口消费者、合法子入口 | 优先验证已有 Fallow boundaries/rule packs；不足再评估 dependency-cruiser，小而确定的编辑器反馈可复用 Oxlint | 必须解析到实际文件，alias/relative/re-export/literal dynamic import 均不能绕过；检查范围内未知入口失败 |
| 循环与传递依赖 | 优先验证 Fallow architecture，再比较其他依赖图工具 | 文件图与领域图分开；type-only 环说明耦合，不直接当作运行时初始化故障 |
| 浏览器运行时可达 server-only | 依赖图分析与 Vinext 构建共同承担 | `use client` 的传递闭包与合法模块级 `use server` 远程引用必须区分，不能简单沿所有源码边一律拒绝 |
| 文件与目录命名 | 已有 filename-case 加确有必要的窄目录检查 | 文件名、框架特殊目录、生成产物分别处理；禁止以目录深度推断职责 |
| 复杂度与渐进结构 | 复用现有复杂度/依赖发现，参照[结构指导](module-design/progressive-structure.md) | 新 warning 阈值与信号尚待校准；不以没有工厂、行数多或角色多判错 |
| 契约内容、授权、幂等/失败行为 | 类型 + 实际消费者/领域行为检查 | 文件存在、导出 interface 或依赖图通过都不能证明语义正确 |
| oRPC 变更后的 SDK/CLI 漂移 | 既有 `generate:clients` / `check:clients` | 沿用[一致性链](consistency.md)，不混成 import lint 自动修复 |

未来的私有入口约束对 type-only 同样生效：可以从对方 index `import type` 正式契约，不能借类型导入直接进入 contracts 或依赖内部 ORM 推导类型。运行时安全检查则需要区分已擦除类型边。所有字段、函数名和 export 类型仍由 TypeScript 负责，不重做编译器。模块是否应实例化、是否应拆子模块属于设计判断，不建立统一的工厂存在性或角色拆分报错。

依赖工具适配必须实测当前 bundler resolution、`@/`、`.js`→TS、TSX、re-export、type query、dynamic literal、package exports、生成范围和 Vinext 特殊模块。计算动态 import、普通 require、symlink、多个配置及 framework 转换未验证时应保留覆盖限制；不能用“扫描零错误”证明所有入口都受控。

现有规则先继续服务局部反馈。只有新工具在所选模块上提供等价或更强覆盖，并通过合法/非法真实样例，才逐项替换重复实现。模块门控先在完成迁移的试点全范围报错，不用存量文件豁免清单掩盖边界未完成。

## 10. 实施顺序与验收依据

下面是原试点到推广的方法，不能据此重启已接收的实现。当前支持和剩余以本页开头链接的Delivery、领域原生说明及总体接收为准；静态治理工具的独立未接收项不代表产品需要重新迁移。

1. **选择试点并定原生契约**：推荐 Notifications，先保持一个模块。确认消费者、数据与权限语义、所需能力、是否需要实例及内部 helper 归属；用一个 contracts 和根 index 先表达清楚，输出精确迁移表。
2. **迁移一个完整模块**：入口、内部依赖和所有真实调用方一起调整；保留现有授权、幂等、历史事实与 scheduler 延迟加载，不顺带迁数据库或改产品行为。
3. **验证工具适配并加入检查**：用合法消费者、越过私有入口、绕过 alias、错误角色、重导出和运行环境反例验证实际 parser/resolver；只为选定模型建立门控。
4. **按真实收益推广**：再细化 Billing 的契约/文件职责，只有必要时拆子模块；纯工具使用语义目录的 index，页面/浏览器组件沿用原生结构。按实际复杂度渐进调整，旧模块结合改动逐个迁移。

验收关注：新 Agent 能从目录与入口找到契约、实现和组合处；改私有 store 不需要消费者理解其布局；四类真实调用仍满足权限与失败语义；越界导入有具体诊断与推荐入口；合法纯类型/组件/Server Function 用法不误报。还需测量新增检查的本地反馈成本，不能用告警数量或文件数替代收益。

用户已明确目录逻辑模块、index 纯导出、contracts 拥有接口/公共协议值、实现依约、实例按需和渐进结构等原则。Notifications 的[本批治理增量](../../.controller/engineering-governance/enforcement/delivery.md)已接公开边界三规则并修复公开签名类型误报，领域聚焦回归通过；集中接收仍待完成。共享工作区另有 Notifications 工厂/ports/runtime/adapters 实现线，其当前职责由[模块原生说明](../../packages/saas-server/src/modules/notifications/README.md)拥有，业务语义与完整运行时验收不归入本批规则交付。Billing 的职责与消费者图及新增 warning 校准继续保留后续，当前治理支持以[架构规则](architecture.md)和实际源码为准。

## 11. 官方来源与采用范围

| 来源 | 支持的判断 | 当前采用范围 |
| --- | --- | --- |
| [C4 Component](https://c4model.com/abstractions/component) / [Component diagram](https://c4model.com/diagrams/component) | 在同一部署内部按职责/接口描述组件；图的粒度不等于每个目录或独立服务 | 本文保留职责与调用角色视图；没有将源码采样伪装成完整 C4 模型 |
| [TypeScript paths](https://www.typescriptlang.org/tsconfig/paths.html) | paths 用于解析映射，不改变 emit 路径，更不提供模块私有性 | 本仓 alias 只用于定位；封装需要可执行依赖约束 |
| [Node package exports](https://nodejs.org/api/packages.html#package-entry-points) | 包可定义公开入口；exports 不是阻断绝对文件路径的安全沙箱 | 沿用真实 SDK 包边界；不为所有内部模块拆包 |
| [React use client](https://react.dev/reference/rsc/use-client) / [use server](https://react.dev/reference/rsc/use-server) | client 边界传播到传递依赖；Server Function 有独立远程调用规则 | 后续依赖分析必须区分框架调用，Vinext 适配仍需本仓验证 |
| [Fallow boundaries 配置](https://fallow.tools/docs/configuration/boundaries/) / [architecture CLI](https://fallow.tools/docs/cli/architecture/) / [源码](https://github.com/fallow-rs/fallow)；本地 `fallow --help` / `config-schema` | 当前已有 architecture、guard、zones/rules/coverage 与 type-only 配置接口；区域 first-match、未匹配文件不受限制 | 已核对官方说明、CLI 3.38.1 和原生 schema；优先评估现有能力，尚未配置领域规则或实测解析覆盖 |
| [dependency-cruiser rules](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md) / [options](https://github.com/sverweij/dependency-cruiser/blob/main/doc/options-reference.md) | 完整依赖检查的候选原生配置与解析选项入口 | 保存来源；尚未安装或完成本仓适配，本轮网络读取失败，不声称核对了其当前 API |
| [TypeScript project references](https://www.typescriptlang.org/docs/handbook/project-references.html) | 独立 TS project 的构建与声明关系 | 仅保留物理项目演进候选，不当作本仓现成私有入口机制 |

C4、TypeScript paths、Node、React 和 Fallow 页面在本轮实际 HTTP 读取成功；读取成功不表示工具/框架适配完成。通用工具研究继续见[研究资料](research.md)，每条落实后的规则仍按[规则文档约定](rules.md)记录原因、原理、覆盖、限制、修复、例外、验证与移除条件。
