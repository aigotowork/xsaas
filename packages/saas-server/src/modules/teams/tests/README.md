# Teams 服务测试

验证团队服务、管理操作和浏览器工作区选择的授权及提交边界。

Vitest 以显式身份、TeamRepo contract fixture 和效果依赖构造原生服务；D1 原子写由独立 Repo 的定向行为测试覆盖。

| 路径 | 职责 |
| --- | --- |
| [fixture.ts](fixture.ts) | 可替换的团队 Repo、身份和效果依赖 |
| [service.test.ts](service.test.ts) | 独立实例、容量原子操作、邀请竞争、个人所有者保护和改名效果 |
| [members.test.ts](members.test.ts) | 权限失败优先以及待处理邀请 PII 的访问门禁 |
| [selection.test.ts](selection.test.ts) | cookie 准入、实时成员资格和原生会话选择写入 |

公共能力见 [Teams](../README.md)，个人工作区建立即看 [Workspaces tests](../../workspaces/tests/README.md)。
