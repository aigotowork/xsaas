# SEO 后台读取测试

验证后台 SEO 门面在授权后使用一次原生读取依据，保留来源关闭和不确定状态。

测试父级 administration，通过受控领域 reader 观察调用次数与失败传播。

| 路径 | 职责 |
| --- | --- |
| [administration.test.ts](<administration.test.ts>) | 授权先行、树投影、关闭来源和未知候选行为 |

实现见[administration.ts](../administration.ts)，候选和库存契约见[SEO pages](../../../modules/seo/pages/README.md)。
