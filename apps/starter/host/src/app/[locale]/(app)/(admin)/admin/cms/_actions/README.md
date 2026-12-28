# CMS 版本操作回归

保留版本恢复原生操作在隔离 capability 下的输出、拒绝和写后缓存报告回归。生产绑定位于服务端 browser operations，框架完成回调另有宿主覆盖。

测试通过共享契约 fixture 注入 CMS entry capability；它不替代真实 HTTP 或 Action 的准入测试。

| 路径 | 职责 |
| --- | --- |
| [version-actions.test.ts](<version-actions.test.ts>) | 恢复调用、写后 purge 警告和 CMS 能力拒绝 |

生产实现见[版本操作](<../../../../../../../../../../../packages/saas-server/src/runtime/http/browser/operations/cms/versions.ts>)；框架完成行为见[CMS completion 回归](<../../_actions/cms-completion.test.ts>)；界面见[版本历史](<../../../../../../../../../../../packages/saas-admin/src/features/cms/[collection]/_components/version-history.tsx>)。
