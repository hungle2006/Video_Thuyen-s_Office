// HTTP/JSON-RPC transport only; business tools and authorization are injected.
import { InputError } from './core.js';
import { mime } from './security.js';
import { defs } from './tool-catalog.js';

const protocols = ['2025-11-25', '2025-06-18', '2025-03-26'];
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safeErr = err => err instanceof InputError ? err.message : 'Internal operation failed';

export function createMcpHttp({ json, body, call, hasScope }) {
  return async function rpc(req, res, actor) {
    if (req.method === 'GET' || req.method === 'DELETE') {
      res.writeHead(405, { allow: 'POST' });
      return res.end();
    }
    if (req.method !== 'POST') return json(res, 405, { error: 'POST required' });
    if (mime(req) !== 'application/json') return json(res, 415, { error: 'JSON required' });
    if (req.headers.accept && !req.headers.accept.split(',').some(
      x => ['application/json', 'application/*', '*/*'].includes(x.split(';')[0].trim().toLowerCase())
    )) return json(res, 406, { error: 'JSON response must be accepted' });
    if (req.headers['mcp-protocol-version'] && !protocols.includes(req.headers['mcp-protocol-version'])) {
      return json(res, 400, { error: 'Unsupported MCP protocol version' });
    }

    let message;
    try { message = await body(req); } catch {
      return json(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Invalid JSON request' } });
    }
    const validId = (typeof message.id === 'string' && message.id.length <= 256) || Number.isSafeInteger(message.id);
    const id = validId ? message.id : null;
    const reply = result => json(res, 200, { jsonrpc: '2.0', id, result });
    const error = (code, message, status = 200) => json(res, status, { jsonrpc: '2.0', id, error: { code, message } });

    if (message.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
        (Object.hasOwn(message, 'id') && !validId) ||
        (message.params !== undefined && !isObject(message.params))) {
      return error(-32600, 'Invalid request', 400);
    }
    if (!Object.hasOwn(message, 'id')) {
      if (!message.method.startsWith('notifications/')) return error(-32600, 'Unsupported notification', 400);
      res.writeHead(202);
      return res.end();
    }

    switch (message.method) {
      case 'initialize':
        return reply({
          protocolVersion: protocols.includes(message.params?.protocolVersion) ? message.params.protocolVersion : protocols[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'thuyens-office', version: '0.3.2' }
        });
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({
          tools: Object.entries(defs).filter(([name]) => hasScope(actor, name))
            .map(([name, [description, , inputSchema]]) => ({ name, description, inputSchema }))
        });
      case 'tools/call':
        try {
          const result = await call(message.params?.name, message.params?.arguments ?? {}, actor, res.getHeader('x-request-id'));
          return reply({
            content: result?.image
              ? [{ type: 'image', mimeType: 'image/jpeg', data: result.image }, { type: 'text', text: 'Timestamp: ' + result.atSeconds + 's' }]
              : [{ type: 'text', text: JSON.stringify(result) }]
          });
        } catch (err) {
          return reply({ isError: true, content: [{ type: 'text', text: safeErr(err) }] });
        }
      default:
        return error(-32601, 'Method not found');
    }
  };
}
