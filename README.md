# 脉络 Weave

[English](README.en.md) · [接入指南](mcp/README.md) · [MIT](LICENSE)

脉络是一个让 AI 助手跨会话接着做项目的 MCP 服务。需求、设计取舍、资料和验收结果都保存在项目的 Markdown 文件里。

> 接着做上次的弱网重连。还有哪种情况没测？

助手可以从原需求查到，授权有效时恢复会话已经测过，断网期间撤销授权还没测。补测后，它可以把结果写回对应条件。下次实现或共用规则发生变化时，脉络会标出需要复核的结果。

## 在项目里怎么放

```text
.weave/
  module.md                 项目入口
  network/
    module.md               远程连接模块
    reconnect.md            重连需求、设计和验收
    assets/
      interview.txt         访谈原件
```

每个模块就近保存资料。其他主题引用同一份原件，想法被采纳后可以在原文里继续完善。

## 试用 3.0 开发版

在本仓库根目录使用 Node.js 22.13 或更新版本构建。

```sh
npm ci --prefix mcp
npm run build --prefix mcp
```

在支持 stdio MCP 的客户端里配置 `node`，参数填生成的 `mcp/dist/workflowx-mcp.cjs` 的绝对路径。[只读配置示例](mcp/README.md#运行)介绍了如何绑定项目。无需另装 Skill 或 Hook。

只读查询不会创建文件。开启写入后，先预览差异，获准再提交。3.0 目前供独立试用，JanusX 与蓝图仍使用 [WorkflowX 1.1.0](https://github.com/TreeX-xx/WorkFlowX/tree/1e281937114639dfe1f0dda3ab69cc3323f6155a)。
