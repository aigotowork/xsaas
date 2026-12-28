# 营销管理呈现回归

覆盖营销工作区、活动原生字段、资源上下文与代码签发差异结果的界面语义。

[forms.test.tsx](<forms.test.tsx>) 在真实 AdminConsoleProvider 和语言 catalog 下静态渲染 [营销组件](<../_components/README.md>)，替换 Action 调用；这些断言验证界面合同。

| 路径 | 职责 |
| --- | --- |
| [forms.test.tsx](<forms.test.tsx>) | 本地化页签、推荐规则、资源写入门禁和同键差异呈现 |

修改被测界面从 [工作区组合](<../_components/workspace.tsx>) 进入；实际业务行为的依据见 [营销领域](<../../../../../../docs/promotion/README.md>)。
