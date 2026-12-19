// Renders Sculta GLBs with the three.js lighting rig in render.html.
// usage: node render.mjs <model.glb> <icon|hero> <out.png> [size] [none]   (none = transparent final icon)
import { chromium } from '/usr/lib/node_modules/playwright/index.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const dir = path.dirname(new URL(import.meta.url).pathname);
const [model, view, out, size = '1024', bg = ''] = process.argv.slice(2);
if (!model || !view || !out) throw new Error('usage: node render.mjs <model.glb> <icon|hero> <out.png> [size] [bg]');

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: +size, height: +size } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.error('[pageerror]', e.message));
  // Serve this folder under a fake origin so module imports and the GLB fetch are same-origin.
  await page.route('http://render.local/**', async route => {
    const file = path.join(dir, decodeURIComponent(new URL(route.request().url()).pathname));
    if (!file.startsWith(dir + path.sep)) return route.fulfill({ status: 403 });
    try {
      const type = file.endsWith('.html') ? 'text/html' : 'model/gltf-binary';
      await route.fulfill({ body: await readFile(file), contentType: type });
    } catch { await route.fulfill({ status: 404 }); }
  });
  const qs = new URLSearchParams({ model, view, size, bg });
  await page.goto(`http://render.local/render.html?${qs}`);
  await page.waitForFunction(() => window.__done === true, null, { timeout: 180000 });
  await page.locator('canvas').screenshot({ path: out, omitBackground: bg === 'none' });
  console.log('rendered', out);
} finally {
  await browser.close();
}
