# 系统操作确认

展示系统维护操作、确认影响，并显示执行中与结果反馈。

[系统页面](<../screen.tsx>) 传入 AdminSystemActionAvailability；组件按能力过滤入口，调用 [runSystemAction](<../../../../../../apps/starter/generated/actions/administration.ts>)，实际执行由系统服务负责。

| 路径 | 职责 |
| --- | --- |
| [system-actions.tsx](<system-actions.tsx>) | 操作卡片分组、可用性、确认弹窗及并发交互限制 |

调整可用性或执行语义读 [系统操作服务](<../../../../../saas-server/src/modules/administration/system-actions/README.md>)；整体页面见 [系统入口](<../README.md>)。
