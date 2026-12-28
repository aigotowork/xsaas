# 生产宿主源码

保留 Vinext 页面、公开内容表示、本地化根布局和请求代理。产品及后台界面由应用 SPA 拥有，领域服务与传输契约由共享服务端工作区拥有。

Worker 将站点请求交给这里的框架路由；页面消费已组装的服务或挂载浏览器应用，不在此建立第二套领域规则。

| 路径 | 职责 |
| --- | --- |
| [app/](<app/README.md>) | 公开 SSR、认证、SPA 准入与原生机器协议 |
| [proxy.ts](<proxy.ts>) | locale、来源和路由请求适配 |
| [proxy.test.ts](<proxy.test.ts>) | 代理规范化与请求边界回归 |

宿主配置见[host 入口](<../README.md>)；服务装配见[server composition](<../../../../packages/saas-server/src/composition/README.md>)；存储语义从[storage 入口](<../../../../packages/saas-server/src/runtime/storage/README.md>)进入。
