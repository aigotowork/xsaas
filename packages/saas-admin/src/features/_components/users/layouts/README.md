# 用户概要布局

用响应式区域排列身份、联系方式、账户及 passkey 相关内容。

[UserOverview](<../user-overview.tsx>) 提供各内容槽；本目录只负责 AntD 网格与间距，数据读取由调用方完成。

| 路径 | 职责 |
| --- | --- |
| [user-overview-layout.tsx](<user-overview-layout.tsx>) | identity/contact/account/passkeys 内容槽与响应式网格 |

修改区块内容读 [概要组合](<../user-overview.tsx>)；其余详情分工见 [用户组件](<../README.md>)。
