# 旧文档发现地址

兼容 `/docs/llms.txt`，永久重定向到统一根发现文件。

GET 使用 SITE_URL 和 LLMS_TXT_PATH 构造目标，不在旧地址维护第二份正文。

| 路径 | 职责 |
| --- | --- |
| [route.ts](<route.ts>) | 构造根 llms.txt 的 301 响应 |
| [route.test.ts](<route.test.ts>) | 验证永久跳转目标 |

正文生成进入[根 llms.txt](<../../llms.txt/README.md>)；URL 常量见[跨领域常量](<../../../../../config/constants.ts>)。
