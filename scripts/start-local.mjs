// Convenience entrypoint for a trusted, private terminal. No MCP listener.
import {randomBytes} from 'node:crypto';
if(!process.env.OWNER_TOKEN){
 process.env.OWNER_TOKEN=randomBytes(32).toString('hex');
 console.log('Owner token (local terminal only; do not share): '+process.env.OWNER_TOKEN);
}
process.env.MCP_LOCAL_DISABLED='1';
delete process.env.MCP_TOKEN;
delete process.env.MCP_PROJECT_IDS;
delete process.env.MCP_TOOL_SCOPES;
await import('../src/server.js');
