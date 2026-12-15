import { cp, mkdir } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const output = new URL('dist/', root);
await mkdir(output, { recursive: true });
for (const name of ['public', 'server.js', 'cycles.js']) {
  await cp(new URL(name, root), new URL(name, output), { recursive: true });
}
console.log('Production files are ready. Start with node dist/server.js.');
