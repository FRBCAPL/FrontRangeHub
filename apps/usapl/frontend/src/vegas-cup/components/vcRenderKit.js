/** Test-only: compiles Vegas Cup JSX with esbuild and renders it to static HTML (no Supabase). */
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../../..');
const outDir = path.join(root, 'node_modules', '.cache', 'vegas-cup-render');
const cache = new Map();

const stubs = {
  name: 'vegas-cup-stubs',
  setup(b) {
    mkdirSync(outDir, { recursive: true });
    const supabaseStub = path.join(outDir, 'supabase-stub.mjs');
    writeFileSync(supabaseStub, 'export const supabase = null;\n');
    const routerStub = path.join(outDir, 'router-stub.mjs');
    writeFileSync(routerStub, [
      "import React from 'react';",
      'export const NavLink = ({ children }) => React.createElement("a", null, children);',
      'export const Link = ({ children }) => React.createElement("a", null, children);',
      'export const useParams = () => ({});',
      'export const useSearchParams = () => [new URLSearchParams(""), () => {}];',
    ].join('\n'));
    b.onResolve({ filter: /^@shared\/config\/supabase\.js$/ }, () => ({ path: supabaseStub }));
    b.onResolve({ filter: /^react-router-dom$/ }, () => ({ path: routerStub }));
  },
};

export async function loadComponent(file) {
  if (cache.has(file)) return cache.get(file);
  const outfile = path.join(outDir, `${path.basename(file, '.jsx')}-${process.pid}.mjs`);
  await build({
    entryPoints: [path.join(here, file)],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile,
    jsx: 'automatic',
    loader: { '.css': 'empty' },
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    plugins: [stubs],
    logLevel: 'silent',
  });
  const mod = await import(pathToFileURL(outfile).href);
  cache.set(file, mod);
  return mod;
}

export async function render(file, props = {}, exportName = 'default') {
  const [mod, React, server] = await Promise.all([loadComponent(file), import('react'), import('react-dom/server')]);
  return server.renderToStaticMarkup(React.createElement(mod[exportName], props));
}
