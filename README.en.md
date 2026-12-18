# Weave

[中文](README.md) · [Setup guide in Chinese](mcp/README.md) · [MIT](LICENSE)

Weave is an MCP server that helps AI assistants pick up project work in a new conversation. Requirements, design decisions, source materials and verification results live in the project's Markdown files.

> Let's finish the reconnect work. Which case still needs a test?

The assistant can look up the original requirement and see that reconnecting an authorized device passed. Revoking access while offline still needs a test. After running it, the assistant can record the result on that check. When a tracked input or shared rule changes, Weave flags the affected results for review.

## Project layout

```text
.weave/
  module.md                 Project overview
  network/
    module.md               Networking module
    reconnect.md            Requirement, design and checks
    assets/
      interview.txt         Original interview
```

Each module keeps its own source materials. Other topics can reference the same file, and an idea can become a requirement in place.

## Try the 3.0 development build

Run these commands at the repository root with Node.js 22.13 or later.

```sh
npm ci --prefix mcp
npm run build --prefix mcp
```

In a stdio MCP client, set the command to `node` and use the absolute path to `mcp/dist/weave-mcp.cjs` as its argument. Point `WEAVE_WORKSPACE_ROOT` at your project and start with `WEAVE_NOTE_ACCESS=read-only`. No extra skill installation or hooks are required.

Queries leave the project untouched. With write access, review the preview and commit only authorized changes. JanusX and Blueprint Plus use the same Weave API. See the [migration guide](mcp/README.md#迁移到-weave) for standalone clients.
