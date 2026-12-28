# SEO 工作区组件

展示目录及候选页面事实，协调有界检查，并将规则预期与实际观测分别呈现。

SEO 概览、目录、详情、checks 和 sitemap 路由复用这些块；安全 DTO 来自 application，检查请求通过 [content HTTP projection](<../../../../../../apps/starter/generated/browser/content.ts>)，精确协议来自 SEO checks。

| 路径 | 职责 |
| --- | --- |
| [seo-overview.tsx](<seo-overview.tsx>) | basis、完整性、数量及工作区入口 |
| [seo-directory.tsx](<seo-directory.tsx>) | 候选目录、路径分组、选择与检查入口 |
| [seo-directory.css](<seo-directory.css>) | 路径分组帮助链接在 Ant Typography 中各交互状态的下划线 |
| [seo-directory-filters.tsx](<seo-directory-filters.tsx>) | 目录查询字段及校验反馈 |
| [seo-directory-filters.test.tsx](<seo-directory-filters.test.tsx>) | 目录筛选和本地化呈现回归 |
| [seo-page-detail.tsx](<seo-page-detail.tsx>) | 候选事实、解析 metadata、来源位置与检查 |
| [seo-common.tsx](<seo-common.tsx>) | 目录依据、计数、查询错误和分页单元 |
| [seo-check-panel.tsx](<seo-check-panel.tsx>) | 当前会话选择与显式规则/HTTP/XML 检查 |
| [seo-check-report.tsx](<seo-check-report.tsx>) | 检查报告、观测边界、目标导航和证据下载 |
| `seo-*.stories.tsx`、[场景数据](<seo-workspace.fixture.ts>) | 目录依据、筛选、选择、来源失败和不完整观测的真实组件场景 |
| [seo-console.preview.tsx](<seo-console.preview.tsx>)、[seo-actions.mock.ts](<seo-actions.mock.ts>) | 场景复用后台 provider；仅 Storybook 用有界 Action 替身隔离 Worker 与外部请求 |

精确报告字段见 [检查协议](<../../../../../saas-server/src/modules/seo/checks/protocol/index.ts>)；目录与候选模型见 [页面事实](<../../../../../saas-server/src/modules/seo/pages/README.md>)。

报告表的 HTTP / XML 展开列使用对应目录标题为表头命名；路径分组中的行内跳转始终带下划线，不能只靠文字颜色区分。场景在选择重建检查会话后重新定位按钮，并等待原生 Select / 加载图标完成状态切换；滚动表的 header / body 分表不是业务条目数量。

有界报告筛选使用 Select 的非虚拟列表，让实际可见条目具有原生 `option` 角色，而不是只向辅助技术提供隐藏的虚拟镜像。目标链接的可访问名称包含其可见路径；候选选择列和每行复选框各有名称。检查按钮复用同一份已翻译文字作为可见与可访问名称，并以 `aria-busy` 表达请求状态，避免退出动画中的 loading 图标改变操作名称。原生 ProTable 选择提示与选中行的颜色仍由共享后台 provider 拥有。

`CheckRefused` 保留传输 rejection，经真实 Action adapter 显示明确的 `NETWORK_ERROR` 消息，再用原生类型允许的空 envelope 重试，验证缺少结果反馈、相同选择的精确两次请求及按钮状态恢复；两次均不生成成功报告。
