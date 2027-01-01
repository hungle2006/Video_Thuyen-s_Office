import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { publicRoutes } from './public-routes.js';

const policy = "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

export function createStaticApi(publicDir) {
  return async (req, res, path) => {
    if (req.method !== 'GET' || !Object.hasOwn(publicRoutes, path)) return false;
    const entry = publicRoutes[path];
    const bytes = await readFile(resolve(publicDir, entry.file));
    const headers = {
      'content-type': entry.contentType + (entry.security ? '; charset=utf-8' : ''),
      'x-content-type-options': 'nosniff'
    };
    if (entry.security) headers['content-security-policy'] = policy;
    if (entry.gzip) headers['content-encoding'] = 'gzip';
    if (entry.length) headers['content-length'] = bytes.length;
    res.writeHead(200, headers);
    res.end(bytes);
    return true;
  };
}
