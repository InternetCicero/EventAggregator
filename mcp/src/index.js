#!/usr/bin/env node
// MCP-Server für den Student Hub (stdio). Nur lesend: Er kennt keinen Schreibzugriff.
// Konfiguration über die Umgebung: STUDENT_HUB_URL, ADMIN_USER, ADMIN_PASSWORD.
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { createClient } = require('./client');
const { tools } = require('./tools');

function createServer(client) {
  const server = new McpServer({ name: 'student-hub', version: '1.0.0' });
  for (const t of tools) {
    server.registerTool(
      t.name,
      { description: t.description, inputSchema: t.input, annotations: { readOnlyHint: true, openWorldHint: false } },
      async (input) => {
        try {
          const data = await t.run(client, input || {});
          return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
        } catch (err) {
          return { isError: true, content: [{ type: 'text', text: `Fehler: ${err.message}` }] };
        }
      },
    );
  }
  return server;
}

async function main() {
  const client = createClient({
    baseUrl: process.env.STUDENT_HUB_URL,
    user: process.env.ADMIN_USER,
    password: process.env.ADMIN_PASSWORD,
  });
  await createServer(client).connect(new StdioServerTransport());
}

if (require.main === module) {
  main().catch((err) => {
    console.error('student-hub-mcp:', err.message);
    process.exit(1);
  });
}

module.exports = { createServer };
