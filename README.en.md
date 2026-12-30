# Weave

[中文](README.md) · [Run the demo](#run-the-demo) · [MCP guide in Chinese](mcp/README.md) · [MIT](LICENSE)

**Pick up an unfinished check in a new session.** Weave is a local MCP server that keeps requirements, decisions, source material and test evidence in Markdown alongside your code. An assistant can trace a changed file back to a requirement and see which results still apply.

![A new session finds an untested reconnect case. Both checks pass after testing revoked access. A change to the source marks both results stale.](docs/assets/weave-reconnect-en.svg)

## Run the demo

Use Node.js 22.13 or later at the repository root. The current stable release is [**3.0.0**](https://github.com/TreeX-xx/Weave/releases/tag/mcp-v3.0.0).

```sh
npm ci --prefix mcp
npm run build --prefix mcp
node mcp/demo.mjs
```

The [demo](mcp/demo.mjs) opens three independent MCP connections to a temporary project. It uses a local function to simulate reconnection, needs no model key and removes the sample project when it exits.

1. **Check the common case.** The first session verifies that valid access restores a session, records the result for `reconnect#resume` and disconnects.
2. **Find the missing case.** A new session finds `reconnect#revoked`. The script checks that revoking access while offline requires pairing again. It inspects the proposed change before saving the result.
3. **Change the implementation.** The script edits the source file named in the requirement. A third, read-only connection finds that both results need review.

The two columns below track valid and revoked access.

```text
resume / revoked  →  pass / untested
resume / revoked  →  pass / pass
resume / revoked  →  stale / stale
```

A `stale` result means an input changed. Rerun the check to find out whether the new code passes. You or your assistant run the tests. Weave saves the evidence and tracks when it needs review.

## Connect your project

Add this configuration to a client that supports stdio MCP. Replace both absolute paths with the built server file and your project directory. Start with read-only access.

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

Read-only queries create no files. For a new project, start with the [sample module and requirement](mcp/README.md#主题示例) or enable writes and use `weave_init`. You can commit the files alongside your code.

```text
.weave/
  module.md                 Project entry
  network/
    module.md               Network module
    reconnect.md            Requirement, source inputs and checks
    assets/interview.txt    Source material shared across topics
```

| Ask your assistant | Tools |
| --- | --- |
| “I edited the reconnect handler. Which checks need another run?” | `weave_list` finds requirements by file. `weave_context` shows their status. |
| “What should happen if access is revoked while offline?” | `weave_get` reads a specific check or source document. |
| “I tested the fix. Show me the proposed change first.” | `weave_write` previews the edit and applies it after confirmation. |

Set `WEAVE_NOTE_ACCESS` to `read-write` only for a project you intend to edit. The demo automatically applies validated previews only inside its temporary directory.

## Existing users and contributors

- The JanusX Weave plugin pins its own server version. Blueprint Plus can read the same project files. Standalone clients can use Weave without JanusX, extra skills or hooks.
- When migrating a standalone WorkflowX MCP client, keep your existing `.weave/` files. Follow the [migration table](mcp/README.md#迁移到-weave) to update the server name, entry point and access variables. The older workflow templates are maintained separately.
- After changing the server, run `npm run build --prefix mcp` and `npm test --prefix mcp`. See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution process.

[Legacy workflow animation](docs/assets/06-workflow-animation-en.gif) · [Legacy module example](docs/assets/07-maintained-notes.png)
