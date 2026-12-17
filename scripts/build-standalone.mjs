// Bundles the whole game into one HTML file that runs from disk (no server needed).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const out = await build({
  entryPoints: ['src/main.tsx'], bundle: true, minify: true, format: 'iife', write: false,
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, target: 'es2022', logLevel: 'warning',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('src/styles/app.css', 'utf8');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/AimForge.html',
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AimForge — 3D Aim Trainer</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`);
console.log('dist/AimForge.html', Math.round(js.length / 1024), 'KB of JS');
