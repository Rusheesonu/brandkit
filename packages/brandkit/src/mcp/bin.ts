#!/usr/bin/env node
/**
 * brandkit-mcp: the MCP server entry point for Claude Desktop, Cursor and friends.
 * In client configs use `npx -y @rushi98/brandkit mcp`: the unscoped names "brandkit" and "brandkit-mcp" aren't this project.
 *   brandkit-mcp              stdio
 *   brandkit-mcp --http 3333  Streamable HTTP at http://localhost:3333/mcp
 */
import { startHttp, startStdio } from "./server.js";

try {
  process.loadEnvFile();
} catch {
  /* env comes from the client config instead */
}

const i = process.argv.indexOf("--http");
if (i >= 0) await startHttp(parseInt(process.argv[i + 1] ?? "3333", 10) || 3333);
else await startStdio();
