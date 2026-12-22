// Note: .agents/notes/distribution/module.md
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ErrorCode, ListResourcesRequestSchema, ListToolsRequestSchema, McpError, ReadResourceRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { z } from 'zod'
import { zodToJsonSchema } from 'zod-to-json-schema'
import bundle from 'weave:bundle'
import { noteTools } from './notes.mjs'
import { blueprintIndex } from './blueprint.mjs'
import { pages } from './pages.mjs'

// Never let an outdated launcher silently lose workspace or read-only restrictions.
if (['WORKFLOWX_WORKSPACE_ROOT', 'WORKFLOWX_NOTE_ROLE', 'WORKFLOWX_NOTE_ACCESS'].some(key => key in process.env)) {
  throw new Error('Migrate the legacy MCP environment to WEAVE_* before starting Weave.')
}
const { version, documents } = bundle
const prefix = 'weave://rules/'
const instructions = documents.instructions
const server = new Server({ name: 'weave', title: '脉络 Weave', version },
  { capabilities: { tools: {}, resources: {} }, instructions })
const resources = Object.keys(documents).map(name => ({
  name, uri: prefix + name, mimeType: name.endsWith('.json') ? 'application/json' : 'text/markdown',
}))
const pager = pages()
const notes = noteTools(server)
if (notes.workbench) resources.push({ name: 'blueprint', uri: blueprintIndex, mimeType: 'application/json' })
const tools = [{
  name: 'weave_read', description: '读 socratesX、engineeringX、knowledge 或 list。',
  parameters: z.object({ resource: z.string().min(1).max(512).optional(), cursor: z.string().max(64).optional() }).strict(),
  call({ resource = 'instructions', cursor }) {
    const key = resource.startsWith(prefix) ? resource.slice(prefix.length) : resource
    if (key === 'list') return { resources: Object.keys(documents) }
    if (!Object.hasOwn(documents, key)) throw new Error('Unknown resource. Read instructions for Weave guidance, or list for current resources.')
    const short = ['instructions', 'socratesX', 'engineeringX'].includes(key)
    return pager.text(key, cursor, {}, documents[key], short ? 200 : undefined)
  },
}, ...notes.definitions]
const definitions = tools.map(({ name, description, parameters, mutation = false }) => {
  const { $schema, ...inputSchema } = zodToJsonSchema(parameters, { $refStrategy: 'none' })
  return { name, description, inputSchema, annotations: { readOnlyHint: !mutation, destructiveHint: name === 'weave_write', openWorldHint: false } }
})

server.setRequestHandler(ListResourcesRequestSchema, async () => ({ resources }))
server.setRequestHandler(ReadResourceRequestSchema, async ({ params }, { signal }) => {
  if (notes.workbench && params.uri.startsWith('weave://blueprint/')) {
    const data = await notes.workbench(params.uri, signal)
    return { contents: [{ uri: params.uri, mimeType: 'application/json', text: JSON.stringify(data) }] }
  }
  const entry = resources.find(r => r.uri === params.uri)
  if (!entry) throw new McpError(ErrorCode.InvalidParams, 'Unknown Weave resource.')
  return { contents: [{ ...entry, text: documents[entry.name] }] }
})
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: definitions }))
server.setRequestHandler(CallToolRequestSchema, async ({ params }, extra) => {
  try {
    const tool = tools.find(t => t.name === params.name)
    if (!tool) throw new Error('Unknown or unavailable tool.')
    const input = tool.parameters.safeParse(params.arguments ?? {})
    if (!input.success) throw new Error('Check parameters: ' + input.error.issues[0].message)
    const value = await tool.call(input.data, extra.signal)
    return { content: [{ type: 'text', text: JSON.stringify(value) }] }
  } catch (error) {
    const message = error.syscall ? 'Workspace operation failed: ' + error.code + '. Check the original before retrying.' : error.message
    return { isError: true, content: [{ type: 'text', text: message.slice(0, 160) }] }
  }
})
server.connect(new StdioServerTransport()).catch(error => { console.error(error.message); process.exitCode = 1 })
