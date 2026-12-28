import { resolveApplicationContext } from "../application/context.mjs";
/** @aiPurpose Generate or check the environment example from pure definitions and catalog price names. */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

import type { ConfigVariableDefinition } from "@xsaas/app/config/contracts.ts";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { getSetupPriceKeys } from "./billing.ts";

const APPLICATION = resolveApplicationContext();
const EXAMPLE_URL = APPLICATION.envExamplePath;
const LOCAL_ORIGIN = `http://localhost:${APPLICATION.ports.host}`;
const COMMAND = `node packages/tooling/src/application/command.mjs --app ${APPLICATION.id}`;
const GENERATE_COMMAND = `${COMMAND} config:generate`;
const SETUP_COMMAND = `${COMMAND} setup`;
const INTRO = `## 项目环境变量示例：只将需要的值写入所选应用 host 目录的 .env。
# 由 ${GENERATE_COMMAND} 生成；配置定义入口为所选应用 config/definitions.ts，修改后重新生成。
# .env.example 可以提交，真实 .env 和 Google 客户端 JSON 不要提交。
# 每项列出用途、来源、条件、敏感性、目标与生效方式；值始终留空或仅为注释示例。
# 保存 .env 不会自动更新 GitHub、Worker 或已构建的网页。
# 操作顺序：${SETUP_COMMAND} --check -> ${SETUP_COMMAND}（确认计划）-> ${SETUP_COMMAND} --check。
# 需要代理时在向导或 .env 填写 HTTP_PROXY / HTTPS_PROXY；已有 proxy 包装命令也可继续使用。
# --check 返回 2 表示还有待办，并非崩溃；pnpm 会显示 ELIFECYCLE。
# 配置完成后审核代码与所选应用的独立发布计划，再由 GitHub Actions 发布固定候选；setup 同步不代表可发布。
# 浏览器构建值的变更需要下一次构建发布。完整说明：docs/setup.md。`;
const GROUP_HELP: Readonly<Record<string, readonly string[]>> = {
  setup: ["setup 的本地输入：SETUP_* 不会成为 Worker 环境变量。", "显式 CLI > shell 环境 > 所选应用 host 目录的 .env > 现有项目；切换项目名时隔离旧 Stripe/Turnstile 资源。"],
  proxy: ["本地代理：仅保存在私有 .env 或启动进程环境，不同步到远端。", "填写代理客户端的 HTTP／混合端口，不使用 SOCKS 端口；HTTPS_PROXY 通常指向支持 CONNECT 的 http:// 地址。", "大写与小写变量均支持；进程环境优先，同一来源中小写变量优先；setup 始终绕过 localhost、127.0.0.1 与 IPv6 回环。", "Node 24.5+ fetch 与支持代理的子命令在下次启动时读取，代理地址中的认证信息应视为密钥。"],
  cloudflare: ["Cloudflare 管理 API 与部署", "API token 使用 Edit Cloudflare Workers 模板并补全 docs/setup.md 的资源权限和账户/zone 范围。", "Worker zone 自动查找需要 Workers Scripts Read；设置 CLOUDFLARE_ZONE_ID 可省去查找。", "队列积压指标使用 SCHEDULER_QUEUE 绑定；消息预览使用 API token。已有 Actions secret 保留。"],
  storage: ["R2 的 S3 兼容接口：可选，仅供外部客户端使用。", "应用上传/读取/删除通过 R2_BUCKET 绑定；setup 不读取 S3 凭据进行资源操作或上传它们。", "从 Cloudflare R2 创建 S3 API 凭据，用于 AWS CLI、rclone、备份与迁移；不是管理 API token。"],
  turnstile: ["Turnstile 人机验证：启用时公钥、私钥须配对。", "setup 必须明确选择 FEATURE_TURNSTILE_ENABLED=true 或 false；未声明时先补选择，不推断应用运行时装配。", "Site Key 进入浏览器构建；Secret Key 仅用于服务端验证。"],
  site: ["站点 origin 与可选 GitHub 徽章", "NEXT_PUBLIC_SITE_URL 通常无需手填；pnpm preview 会设为本地地址。"],
  resources: ["外部资源定位：可选的非密钥运维配置。", "填写后在 /admin/resources 及关联模块提供定向入口；留空仍可打开对应平台。", "不启用 GA 采集、不验证平台权限或资源健康；说明见 docs/external-resources.md。"],
  analytics: ["GA4 分析采集：默认关闭，明确同意后才尝试采集。", "Measurement ID 和数字 Property ID 不同；浏览器就绪不要求 MP secret。", "setup 同步显式开关、Measurement ID 和可选数字 Property ID 到本地／Wrangler vars，下次部署生效；不发送到 GitHub Actions。", "MP secret 仅供 Worker 投递，须手动配置，setup 不上传或验证远端值；不创建 Google 资源、不证明收数。", "操作步骤见 docs/analytics/setup.md；生产凭据不写入示例。"],
  cms: ["CMS 图标服务", "通常保留 Wrangler vars 中的 ICONIFY_API_ORIGIN；setup 不自动修改。"],
  google: ["Google 登录：未配置时两项可留空。", "来源：https://console.cloud.google.com/auth/clients/；选择 Web application 客户端。", "生产来源 https://<生产域名>；回调 https://<生产域名>/api/auth/callback/google，保留已有条目。", `本地默认来源 ${LOCAL_ORIGIN}，回调 ${LOCAL_ORIGIN}/api/auth/callback/google；自定义端口时两处均调整。`, "setup 检查生产回调；客户端 JSON 不授予修改 Google 控制台的权限。"],
  auth: ["Better Auth 认证基础配置：所有登录方式均需要 AUTH_SECRET。", "生成随机密钥：openssl rand -base64 32；至少 32 个字符。本地与生产分别保管。", "统一认证路径 /api/auth；回调不包含语言前缀。"],
  "github-auth": ["GitHub 用户登录：未配对配置时关闭。", "在 GitHub OAuth App 配置回调 https://<生产域名>/api/auth/callback/github。", `本地使用独立 OAuth App，回调 ${LOCAL_ORIGIN}/api/auth/callback/github。`, "这些 OAuth 凭据与 GITHUB_TOKEN、gh 登录和 GitHub Actions 无关。"],
  oidc: ["可选通用 OpenID Connect：五项均有效时启用，否则关闭。", "原生 genericOAuth 插件默认请求 openid profile email，发现地址为 issuer/.well-known/openid-configuration。", "Better Auth 1.7.15 将通用提供方注册为 social；回调 https://<生产域名>/api/auth/callback/<OIDC_PROVIDER_ID>。", "issuer、client ID、私钥仅服务端可见；公开配置只包含 id、显示名称和类型。"],
  billing: ["Stripe 测试计费与目录价格：当前 setup 只接受 test 密钥。", "server key、browser key、webhook signing secret 三者彼此不可替代。", "前两项来源 https://dashboard.stripe.com/test/apikeys；必须选择同一账户和测试环境/沙箱。", "服务端使用 sk_test_... 或权限足够的 rk_test_...；浏览器使用完整 pk_test_...，不要填成 sk_test_...。", "Stripe CLI 登录可准备资源，不能替代已部署应用的长期 API 密钥；setup 不创建沙箱或生成密钥。", `使用 ${SETUP_COMMAND} --stripe；单独管理所选应用的套餐目录也可用 ${COMMAND} stripe:setup。`, "STRIPE_PRICE_* 是公开资源 ID，支持自定义套餐及 STRIPE_PRICE_ADDON_<ID>[_YEAR]；年付仅在目录启用时需要。", "复制新项目时隔离旧价格与 webhook 引用；客户门户管理付款方式、账单和企业/VAT 信息。"],
  email: ["邮件发送配置：通常在 wrangler.jsonc 的 vars 管理。", "EMAIL 是传输绑定；填写标量配置不表示邮件可投递或发信域名已验证。"],
  testing: ["测试模式：生产部署应保持 false。"],
  features: ["部署功能开关：只接受 true 或 false，默认值以各项说明为准。", "setup 同步显式值到 Wrangler vars 和 GitHub Actions variables，下次构建/部署生效。", "Google/Turnstile 仍须配置完整凭据；关闭新结账不影响 webhook、结算、续费、取消或恢复。", "CMS 默认开启；SEO 索引默认关闭，生产须显式启用。", "需要恢复默认时显式设为对应值后重新运行 setup；留空不会删除远端已有值。"],
};
const DESTINATIONS = { local: "本地输入", "worker-var": "Wrangler vars", "worker-secret": "Worker secret", "github-variable": "GitHub Actions variable", "github-secret": "GitHub Actions secret" };
const ACTIVATIONS = { local: "下一次本地命令", deploy: "下一次部署", build: "下一次构建发布" };

function renderEnvironmentExample(definitions: readonly ConfigVariableDefinition[]): string {
  const groups = Map.groupBy(definitions, (definition) => definition.group);
  const sections = [...groups].map(([group, variables]) => {
    const help = GROUP_HELP[group] ?? [group];
    return [`## ${help[0]}`, ...help.slice(1).map((line) => `# ${line}`), ...variables.map(renderVariable)].join("\n");
  });
  return `${INTRO}\n\n${sections.join("\n\n")}\n\n# D1_DB、KV_STORE、OAUTH_KV、R2_BUCKET、EMAIL、SCHEDULER_QUEUE 是 Wrangler 绑定，不是待填的字符串。\n`;
}

function renderVariable(definition: ConfigVariableDefinition): string {
  return [
    `# [${definition.sensitive ? "私密" : "非密钥"}] ${definition.description}`,
    `# 条件：${definition.requirement}；来源：${definition.source}。`,
    `# 目标：${definition.destinations.map((destination) => DESTINATIONS[destination]).join("、")}；生效：${ACTIVATIONS[definition.activation]}；setup ${definition.setupSync ? "自动同步" : "不自动同步"}。`,
    ...definition.notes.map((note) => `# ${note}`),
    definition.commented === false ? `${definition.name}=` : `# ${definition.name}=${definition.example ?? ""}`,
  ].join("\n");
}

if (import.meta.main) {
  const { values } = parseArgs({ options: { check: { type: "boolean", default: false } }, allowPositionals: false });
  const example = renderEnvironmentExample(getConfigDefinitions({ priceKeys: getSetupPriceKeys() }));
  if (values.check) {
    if (readFileSync(EXAMPLE_URL, "utf8") !== example) {
      console.error(`.env.example is stale. Run ${GENERATE_COMMAND} and review the diff.`);
      process.exitCode = 1;
    }
  } else {
    writeFileSync(EXAMPLE_URL, example);
    console.log("Updated .env.example from configuration definitions and catalog price names.");
  }
}
