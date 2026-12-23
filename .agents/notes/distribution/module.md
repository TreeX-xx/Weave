---
{
  "schema": "harness-note/2",
  "id": "7d9d87b8-8153-4b01-8c0b-fa52f50127cf",
  "kind": "module",
  "lifecycle": "accepted",
  "created": "2026-10-07",
  "updated": "2026-12-23T17:10:12.506Z",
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

The [WorkflowX v2 demonstration](requirements/readme-demo.md) documents the previous workflow. Both READMEs link to the original animation and module diagram separately from the Weave MCP example.

Tool-only clients use the `list` argument to discover the same portable resource names as clients supporting MCP resources. Literal Codex and Claude skill paths from the entry documents also resolve to their packaged originals. The connection instructions preserve existing project rules and host permissions and require an explicit capability check for delegated work.

Public plugin metadata and installation guidance use https://github.com/TreeX-xx/Weave . The legacy harness profile keeps its published identity and digest. The GitHub repository keeps ID 1436023407 after the rename from TreeX-xx/WorkFlowX. Local checkout paths can keep the old name.

[Weave 3.0](../../../mcp/README.md) is the standalone development line. The stdio server is weave. It exposes weave_read for rules and weave_list, weave_get, weave_context, weave_init and weave_write for project knowledge. It delivers short instructions, topic maintenance guidance, a schema and on-demand engineering and Socratic methods. Ordinary conversations require no mode selection. The only project knowledge root is .weave/ in the active worktree. It holds module descriptions, topics and original materials. A query never creates this tree. Answers are paged and any local cache can be rebuilt. [Server](../../../mcp/server.mjs) · [Topic schema](../../../mcp/topic.schema.json) · [Index](../../../mcp/index.mjs)

The [reconnect demo](../../../mcp/demo.mjs) in both READMEs runs the built stdio server in a disposable project. It opens a new connection to find a missing check, verifies a local function, inspects the proposed edit and reads back the saved result. Editing a declared input makes both results stale on the final read-only connection.

Both the initialization text and the tool description name socratesX and engineeringX. Fetch the former for design discussion and challenges, the latter before multi-path, cross-module or risky work. Each fits one page so the decision boundary and self-review remain visible on first read. For authorized maintenance the implementation checklist calls for reading back actual evidence and progress or disclosing unsaved items. Simple edits still follow the short default. This routing depends on client and model behavior.

Changing worktrees invalidates pending edits, reads and cursors. A write requires a session-bound preview. Full replacement requires a complete read of the Topic. For a verification result, read the individual check before running the test. Preview with its reference, actual method and result. A single proof or progress update preserves reads of untouched checks and progress on the exact same prior Topic revision for this connection only. Each still needs its own fresh preview. The server checks the Topic and declared inputs again at submission. It cannot verify that the caller ran a command. When the host explicitly sets WEAVE_NOTE_ACCESS to evidence for a fixed WEAVE_WORKSPACE_ROOT, its only write grant covers individual verification results on existing confirmed topics. The agent must still honor a request to skip saving. Capture mode only adds a draft idea or confirmed decision in the selected module. Original materials are append-only. Read-only service connections cannot write. Single-file commits do not cover cross-file changes or guarantee exclusion of outside editors. [Editor](../../../mcp/editor.mjs) · [Round-trip and isolation checks](../../../mcp/test.mjs)

Delivery progress is independent of confirmation and check evidence. A changed project path selects affected requirements through inputs and shared rules. The agent reads the relevant checks, runs them and records actual results. A separate progress read permits a narrow preview in read-write mode. The operation preserves check evidence and unrelated YAML. A stale result does not change the delivery stage. [Maintenance](../../../mcp/knowledge.md)

The [Blueprint projection](../../../mcp/blueprint.mjs) is an opt-in MCP resource on a connection bound to one worktree. WEAVE_BLUEPRINT=1 enables the index and full source reads for the visual workbench. Ordinary model connections retain the paged tool surface. The revision covers check status even when only an implementation file changed. Blueprint submits edits through the same read receipt, preview and commit path as a project assistant.

The first planned stable tag is mcp-v3.0.0. The version in mcp/package.json must match the tag suffix. Prereleases are marked separately and skip the JanusX notification. The release archive uses a fixed gzip implementation and timestamp. The source revision, digest and executable size limits are checked at the packaging boundary. [Build](../../../mcp/build.mjs) · [Release](../../../.github/workflows/release-mcp.yml)

The Weave release contains weave-mcp.cjs, its gzip archive and weave-release.json. JanusX pins the build and uses official.weave. Clients must migrate launch arguments and preserve workspace, role and access settings before switching. The server refuses legacy scope variables to avoid broadening access. The older harness-note/2 documents and distribution tools remain separate from the MCP knowledge tree.
