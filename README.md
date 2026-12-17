[English](README.en.md)

# 脉络 Weave

一个通过 MCP 维护工程知识的工作流。把需求、局部设计、决策和验收依据保留在项目自己的 Markdown 里。下次打开会话，可以查到当时的取舍、当前实现和仍待验证的部分。

## 试用 2.0 开发版

使用 Node.js 22.13 或更新版本，在本仓库执行以下命令。

    npm ci --prefix mcp
    npm run build --prefix mcp
    npm test --prefix mcp

将生成的 mcp/dist/workflowx-mcp.cjs 作为单个 stdio 服务运行。客户端只需接入 MCP，按需读取讨论方法与工程标准。无需额外的 Skill 安装、Hook 或模式指令。建议在独立工作树先用只读权限试用。

[配置、示例、工作树授权与限制](mcp/README.md) · [Topic 字段](mcp/topic.schema.json) · [维护规则](mcp/knowledge.md)

## 使用范围

- 模块和主题共用 .agents/knowledge/。需求保留自己的验收条件，局部架构和决策可独立定位。每个模块的 assets/ 统一保管资料。
- 同一份想法可以原地转为需求。工具校验提交前读取的版本，变更先预览，获准后提交。打开或查询项目不创建知识文件。
- 本分支用于独立验证。正式 JanusX 与蓝图尚未切换到新结构。请保留旧 Note，项目负责人自行决定何时重整。

使用已发布的 WorkflowX 1.1.0 或维护旧版受管工程时，请参考 [1.1.0 说明](https://github.com/TreeX-xx/WorkFlowX/tree/1e281937114639dfe1f0dda3ab69cc3323f6155a) 和 [发行版本](https://github.com/TreeX-xx/WorkFlowX/releases)。仓库自身的历史资料和维护脚本仍使用原有规范。

[MIT License](LICENSE)
