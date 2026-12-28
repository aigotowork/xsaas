# 设置页 MCP 连接区块

为账户 API/MCP 页面包装 Agent 接入指南及文档入口。

父页面使用 `McpConnectSection`；客户端片段与端点展示交给 locale 共享的 `ConnectAgentGuide`，本目录负责设置页标题与卡片组合。

| 路径 | 职责 |
| --- | --- |
| [mcp-connect-section.tsx](mcp-connect-section.tsx) | 设置页中的 MCP 接入卡片 |
| [mcp-connect-section.stories.tsx](mcp-connect-section.stories.tsx) | 演示本地化设置卡片、OAuth/API Key 切换与占位密钥说明 |

继续阅读：[共享 Agent 接入指南](../../../shared/agent-connection/README.md)；[设置页面](../README.md)。
