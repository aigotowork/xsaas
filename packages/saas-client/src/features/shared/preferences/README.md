# 语言偏好标记

为账户菜单、语言表单、站点语言选择器和管理端语言覆盖信息提供相同的装饰性标记。可读语言名称、切换操作与偏好保存由调用方负责。

| 路径 | 职责 |
| --- | --- |
| [locale-flag.tsx](locale-flag.tsx) | 将应用 locale 映射到 UI 的语言图案，并提供统一尺寸、边缘和装饰性语义 |

图案来源见 [UI locale 素材](../../../../../ui/src/assets/families/identity/locales.tsx)。调整语言保存与导航时从 [账户设置](../../settings/README.md) 进入；本目录不写 cookie 或发起偏好请求。
