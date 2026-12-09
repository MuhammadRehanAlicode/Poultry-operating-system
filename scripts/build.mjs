// Builds dist/PoultryOS.html: one self-contained file that opens in any modern browser.
// Uses esbuild for JavaScript and the Tailwind v4 compiler for CSS.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Dependencies come from ./node_modules, or from POULTRYOS_MODULES if set.
const modules = process.env.POULTRYOS_MODULES || join(root, 'node_modules');
const require = createRequire(join(modules, '_.js'));
const esbuild = require('esbuild');
const { compile } = require('tailwindcss');

const walk = (dir) => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const js = await esbuild.build({
  entryPoints: [join(root, 'src/main.jsx')],
  bundle: true, minify: true, write: false, format: 'iife', jsx: 'automatic', target: 'es2020',
  nodePaths: [modules], loader: { '.js': 'jsx' }, define: { 'process.env.NODE_ENV': '"production"' },
  external: ['*.css'], legalComments: 'none',
});

// Tailwind: collect every class-like token from the sources and compile them.
const tailwindDir = dirname(require.resolve('tailwindcss/package.json'));
const compiler = await compile(readFileSync(join(root, 'src/styles/index.css'), 'utf8'), {
  base: root,
  loadStylesheet: async (id, base) => {
    const file = id === 'tailwindcss' ? join(tailwindDir, 'index.css') : id.startsWith('tailwindcss/') ? join(tailwindDir, id.slice(12)) : resolve(base, id);
    return { path: file, base: dirname(file), content: readFileSync(file, 'utf8') };
  },
});
const candidates = new Set();
walk(join(root, 'src')).filter((f) => /\.jsx?$/.test(f)).forEach((f) => {
  readFileSync(f, 'utf8').split(/[\s"'`<>{}=;]+/).forEach((t) => t && candidates.add(t));
});
const css = compiler.build([...candidates]);

const fonts = [['Regular', 400], ['Medium', 500], ['SemiBold', 600], ['Bold', 700]].map(([n, w]) => {
  const data = readFileSync(join(root, `src/assets/fonts/Inter-${n}.woff`)).toString('base64');
  return `@font-face{font-family:Inter;font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff;base64,${data}) format("woff")}`;
}).join('');

const icon = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23176B45'/%3E%3Cellipse cx='16' cy='17' rx='7' ry='9' fill='white'/%3E%3C/svg%3E";
const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>PoultryOS</title>
<link rel="icon" href="${icon}">
<style>${fonts}${css}</style>
</head>
<body>
<div id="root"><p style="font:14px system-ui;padding:24px;color:#5F6D66">Loading PoultryOS…</p></div>
<noscript>PoultryOS needs JavaScript enabled.</noscript>
<script>${code}</script>
</body>
</html>
`;
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/PoultryOS.html'), html);
console.log(`dist/PoultryOS.html  ${(html.length / 1024).toFixed(0)} KB`);
