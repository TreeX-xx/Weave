# 脉络 Weave

[English](README.en.md) · [运行演示](#运行演示) · [接入指南](mcp/README.md) · [从 WorkflowX 迁移](mcp/README.md#迁移到-weave) · [MIT](LICENSE)

**换个会话，继续上次没测完的工作。** Weave 是一个本地 MCP 服务。它把项目需求、设计取舍、原始资料和逐项验收结果放在仓库的 Markdown 文件里。新会话可以从相关文件找到需求，查出哪些结论仍然有效。

![弱网重连演示。新会话发现断网期间撤销授权尚未测试，补测后两项通过，重连代码变化后两项都需要复核。](docs/assets/weave-reconnect-zh.svg)

## 运行演示

在仓库根目录使用 Node.js 22.13 或更高版本。当前版本为 [**3.0.0 正式版**](https://github.com/TreeX-xx/Weave/releases/tag/mcp-v3.0.0)。

```sh
npm ci --prefix mcp
npm run build --prefix mcp
node mcp/demo.mjs
```

[示例脚本](mcp/demo.mjs) 在临时目录中启动三次独立的 MCP 连接。它用一个本地函数模拟重连，不需要模型密钥，也不会改动你的项目。退出时自动删除示例目录。

1. **先测正常重连。** 示例确认授权有效时能恢复会话，把结果写入 `reconnect#resume`，然后断开连接。
2. **换会话找漏测项。** 搜索“弱网重连”会找到 `reconnect#revoked`。示例验证授权已撤销时需要重新配对，核对差异后写回结果。
3. **改动实现再查询。** 示例修改需求引用的源文件。第三次连接以只读方式检查，发现两条旧结果都需要复核。

终端中两列依次对应正常重连和授权撤销。

```text
resume / revoked  →  pass / untested
resume / revoked  →  pass / pass
resume / revoked  →  stale / stale
```

`stale` 表示验证依据有变化。重新运行检查后才能判断新代码是否通过。实际项目由你或助手执行测试，Weave 负责保存结果和检查依据。

## 接入自己的项目

在支持 stdio MCP 的客户端中添加下列配置。把两个路径分别替换为构建文件和目标项目的绝对路径。建议先使用只读模式。

```json
{
  "mcpServers": {
    "weave": {
      "command": "node",
      "args": ["/absolute/path/to/Weave/mcp/dist/weave-mcp.cjs"],
      "env": {
        "WEAVE_WORKSPACE_ROOT": "/absolute/path/to/project",
        "WEAVE_NOTE_ACCESS": "read-only"
      }
    }
  }
}
```

只读查询不会创建文件。如果项目尚无 `.weave/`，可按[主题示例](mcp/README.md#主题示例)创建首个模块和需求，或在允许写入后使用 `weave_init`。项目内容可以随代码一起提交到 Git。

```text
.weave/
  module.md                 项目入口
  network/
    module.md               网络模块
    reconnect.md            重连需求、关联源码和验收条件
    assets/interview.txt    访谈原件，可被多个主题引用
```

| 你可以问助手 | 相关工具 |
| --- | --- |
| “改了重连实现，哪些验收条件要重跑？” | `weave_list` 按文件定位需求，`weave_context` 核对状态 |
| “断网时撤销授权，产品约定是什么？” | `weave_get` 读取具体条件及原始资料 |
| “我已经补测，先给我看准备写入的差异。” | `weave_write` 在读写模式下预览，经确认后再应用 |

写入需要 `read-write` 权限。配置前请阅读[工作树与授权](mcp/README.md#工作树与授权)。示例只对临时文件自动应用经过断言核对的预览。

## 现有用户与开发者

- JanusX 的脉络插件使用固定版本，蓝图 Plus 可读取同一份项目资料。独立使用时不依赖 JanusX、Skill 或 Hook。
- 从 WorkflowX 的独立 MCP 迁移时，保留已有 `.weave/` 内容，按[迁移表](mcp/README.md#迁移到-weave)调整服务名、启动文件和权限变量。旧版工作流模板与 MCP 的项目资料分开维护。
- 修改服务后运行 `npm run build --prefix mcp` 和 `npm test --prefix mcp`。开发与贡献约定见 [CONTRIBUTING.md](CONTRIBUTING.md)。

[旧版工作流演示](docs/assets/06-workflow-animation.gif) · [旧版模块维护图](docs/assets/07-maintained-notes-zh.png)
