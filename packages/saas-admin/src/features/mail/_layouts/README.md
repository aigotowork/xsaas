# 邮箱局部布局

把邮箱集合导航、查询条件和当前页面内容排列在统一页面壳内。

收件箱、会话、发送记录和运维页面使用 MailFrame；AdminPage 拥有标题与外部间距，服务读取由各页面完成。

| 路径 | 职责 |
| --- | --- |
| [mail-frame.tsx](<mail-frame.tsx>) | navigation/filters/children 内容槽与纵向布局 |

进入各邮件页面读 [邮箱入口](<../README.md>)；全局页面空间见 [后台布局](<../../_layouts/README.md>)。
