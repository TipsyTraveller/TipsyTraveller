// Serves the exported web build to phones and the TV laptop on the home wifi.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';

const root = resolve('dist-web');
let port = Number(process.env.PORT) || 3000;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.otf': 'font/otf', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.wav': 'audio/wav', '.mp3': 'audio/mpeg',
};

if (!existsSync(join(root, 'index.html'))) {
  console.error('dist-web ontbreekt. Draai eerst: npm run party');
  process.exit(1);
}

const server = createServer((request, response) => {
  let path;
  try {
    path = resolve(join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname)));
  } catch {
    response.writeHead(400).end();
    return;
  }
  const inside = path === root || path.startsWith(root + sep);
  const file = inside && existsSync(path) && statSync(path).isFile() ? path : join(root, 'index.html');
  response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' });
  createReadStream(file).pipe(response);
});

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE' || port >= 3010) throw error;
  console.log(`Poort ${port} is bezet, ik probeer ${port + 1}.`);
  port += 1;
  server.listen(port, '0.0.0.0');
});

server.on('listening', () => {
  const addresses = Object.values(networkInterfaces()).flat()
    .filter((entry) => entry.family === 'IPv4' && !entry.internal);
  console.log('\nTipsyTraveller draait. Open op de laptop:\n');
  addresses.forEach(({ address }) => console.log(`  http://${address}:${port}`));
  console.log('\nKies KERSTEDITIE. Spelers openen de app en typen de kamercode. Zonder app: scan de QR-code op dezelfde wifi. Stoppen: Ctrl+C\n');
});

server.listen(port, '0.0.0.0');
