# PageSeoOverrides 真实消费者导出

提供方：seocore-sake；反馈方：seocheck-kiki。依据[检查实施Task](../../../../../../../.controller/seo/implementation/checks.md)。

最新定向tsrs报告pages/contracts.ts的PageSeoOverrides不导出，但src/constants/public-site/docs-routes.ts:10、src/constants/public-site/public-routes.ts:2、src/lib/content/sources/code.ts:7均实际import，触发TS2459。建议恢复export，不删真实消费者、不在检查域复制类型。此为原生合同断裂；已定向通知提供方处理。

处理结果：sake确认已恢复PageSeoOverrides export，真实registry消费者保留；candidate取最新源码。
