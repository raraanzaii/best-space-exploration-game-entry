// A tiny static server for game/ (Node 22, standard library only), so Starward Survey can
// be played and photographed locally with no build step: `node serve.ts` serves game/ at
// http://localhost:8080. Any path that climbs out of game/ is refused; otherwise it does
// nothing clever — a development convenience, not a server for the open internet.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const gameRoot = resolve(fileURLToPath(new URL('./game', import.meta.url)));

const argv = process.argv.slice(2);
const portFlagAt = argv.indexOf('--port');
const portWanted = portFlagAt === -1 ? 8080 : Number(argv[portFlagAt + 1]);
const port = Number.isInteger(portWanted) && portWanted > 0 && portWanted < 65536 ? portWanted : 8080;

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
};

function answer(request, response) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const resolvedPath = resolve(join(gameRoot, normalize(decodeURIComponent(url.pathname))));
  if (resolvedPath !== gameRoot && !resolvedPath.startsWith(gameRoot + sep)) {
    response.writeHead(403).end('outside game/');
    return;
  }
  const fileToServe = url.pathname === '/' ? join(gameRoot, 'index.html') : resolvedPath;
  try {
    if (!statSync(fileToServe).isFile()) throw new Error('not a file');
    response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(fileToServe)] ?? 'application/octet-stream' });
    createReadStream(fileToServe).pipe(response);
  } catch {
    response.writeHead(404).end('not found');
  }
}

createServer(answer).listen(port, () => {
  console.log('Starward Survey on http://localhost:' + port);
});
