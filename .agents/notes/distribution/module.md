---
{
  "schema": "harness-note/2",
  "id": "7d9d87b8-8153-4b01-8c0b-fa52f50127cf",
  "kind": "module",
  "lifecycle": "accepted",
  "created": "2026-10-07",
  "updated": "2026-12-17T09:55:48.262Z",
  "moduleState": "implemented",
  "parent": "note://d2499d5b-4ceb-4d46-aa3b-18e5c9b86034/6be08bc0-2ac5-4638-8263-cf9883c7cdae"
}
---

# Rule distribution

## Responsibility

Keep Codex and Claude instructions equivalent while preserving host-local settings and ensuring adopters explicitly select a supported standard.

## Design

Managed skill files and marked entry/agent blocks are synchronized. Commands point to their owning skill rather than duplicate policy. [Rule synchronization](rule-sync.md) describes the version guard. Adopters are upgraded sequentially; applying rules to an old profile must fail before any write.

Use scripts/sync-harness-rules.mjs with an explicit repository list. WorkflowX, agentX and JanusX now pass local managed parity and repeat-apply checks.

[Readiness review](../../../docs/reviews/workflowx-v2.md) findings are repaired and source regressions pass. Teammate files now use managed blocks; unmarked existing files require a merge and fail synchronization without being overwritten. Source rules and downstream integration pass independent local acceptance; exact revisions, historical evidence qualifications and the separate release/push boundary are recorded in the [agentX then JanusX adoption Task](tasks/sync-adopters.md).

[README demonstration refresh](requirements/readme-demo.md) is required before final release after integration stabilizes.

Tool-only clients use the `list` argument to discover the same portable resource names as clients supporting MCP resources. Literal Codex and Claude skill paths from the entry documents also resolve to their packaged originals. The connection instructions preserve existing project rules and host permissions and require an explicit capability check for delegated work.

Public plugin metadata and installation guidance use https://github.com/TreeX-xx/WorkFlowX . The account migration preserves Git history, plugin names, standard identity and original license attribution. Source configuration alone does not prove the new repository has been uploaded or the plugin installed.

[Weave 2.0](../../../mcp/README.md) is the standalone development line. The stdio server keeps the workflowx tool prefix. It delivers short instructions, topic maintenance guidance, a schema and on-demand engineering and Socratic methods. Ordinary conversations require no mode selection. The project source is Markdown under .agents/knowledge/. Modules, checks, tagged sections and assets use stable references. Answers are paged, and any local cache can be rebuilt. [Server](../../../mcp/server.mjs) · [Topic schema](../../../mcp/topic.schema.json) · [Index](../../../mcp/index.mjs)

The host binds one workspace at a time. Changing roots invalidates pending edits and cursors. A write requires a session-bound preview. Replacing a Topic requires a full read of that version in the same session. Capture mode only adds an idea draft or a confirmed decision directly inside the configured module. Original materials are append-only. The read-only service hides and rejects mutations. Single-file commits do not cover cross-file changes or guarantee exclusion of outside editors. [Editor](../../../mcp/editor.mjs) · [Round-trip and isolation checks](../../../mcp/test.mjs)

WorkflowX 1.1.0 remains the pinned client release and the maintenance interface for this repository's own harness-note/2 material. The new service neither reads nor migrates this older corpus. Its local build does not change JanusX or Blueprint. The release archive uses a fixed gzip implementation and timestamp. The source revision, digest and executable size limits are checked at the packaging boundary. [Build](../../../mcp/build.mjs) · [Release](../../../.github/workflows/release-mcp.yml)
