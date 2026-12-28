# 设计系统工作台

本地预览并调整共享设计系统：真实 tokens、基础组件、公共类、TipTap 编辑器和语义素材。生产源码由 [design-system](../../packages/ui/src/README.md) 拥有；工作台消费同一入口，草稿导出不写回生产配置。

| 直属入口 | 职责 |
| --- | --- |
| [prototype/](prototype/README.md) | React/Vite 宿主、共享模块契约与交互模块 |
| [tools/](tools/README.md) | 离线构建、浏览器检查与交付路径 |
| [verification/](verification/README.md) | 聚合验证方法、既有证据与限制 |
| [tasks/](tasks/) | 保留原型实施任务与局部验收归属 |

## 运行与离线交付

在仓库根目录运行 `pnpm run design-system:workbench` 启动开发预览，运行 `pnpm run build:design-system-workbench` 生成 `apps/starter/.build/design-system-workbench/design-system.html`，构建后可直接打开或复制分享。通用启动器可通过 `XSAAS_APP` 选择其他应用，产物写入该应用的 `.build/design-system-workbench/`。生成 HTML 不提交 Git；[构建实现](tools/build.mjs)与[交付路径](tools/release-paths.mjs)是可执行入口。

`pnpm run test:design-system-workbench` 检查离线入口；开发入口可追加 `http://127.0.0.1:5184/`。具体覆盖、草稿协议、原型限制和重跑方法见[使用与离线交付](../../docs/development/design-system-workbench.md)。原设计和工具调研仍保留在原位置，由该专题继续导航。

需要组件/源码/状态观察时，按 [Inspection 接入](../inspection/README.md)设置私有开发配置。开发预览接入中央服务；离线交付保持独立。
