[中文](README.md)

# Weave

Weave is a standalone MCP service for engineering knowledge. It keeps requirements, design decisions, sources and evidence in the project's own Markdown files. A new conversation can pick up the relevant facts and identify checks that still need work.

## Try the 2.0 development build

Run these commands at the repository root with Node.js 22.13 or newer.

    npm ci --prefix mcp
    npm run build --prefix mcp
    npm test --prefix mcp

Register node with the absolute path to mcp/dist/workflowx-mcp.cjs in a stdio client. Start with WORKFLOWX_WORKSPACE_ROOT pointing to an isolated checkout and WORKFLOWX_NOTE_ACCESS set to read-only. No separate skill installation, hooks or mode commands are required.

- Topics and modules live under .agents/knowledge/. Each module keeps original materials in assets/. A requirement can contain independently addressable architecture and decision sections.
- In read-write mode, read the complete Topic before editing. Review the preview and commit its ID only when authorized. The service checks the current version again on commit. Capture mode restricts creation to draft ideas and confirmed decisions in WEAVE_MODULE.
- This alpha is for standalone use. JanusX and Blueprint still ship their pinned release. Existing .agents/notes/ data is left in place. There is no automatic migration.

[Setup and examples in Chinese](mcp/README.md) · [Topic schema](mcp/topic.schema.json) · [Maintenance rules](mcp/knowledge.md)

For installations using WorkflowX 1.1.0, see the [previous guide](https://github.com/TreeX-xx/WorkFlowX/blob/1e281937114639dfe1f0dda3ab69cc3323f6155a/README.en.md) and [releases](https://github.com/TreeX-xx/WorkFlowX/releases). The repository's own historical records and maintenance scripts still use that standard.

[MIT License](LICENSE)
