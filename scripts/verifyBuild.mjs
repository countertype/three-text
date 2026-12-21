#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

function exists(file) {
  return fs.existsSync(file);
}

function sizeOf(file) {
  try {
    return fs.statSync(file).size;
  } catch {
    return 0;
  }
}

function check(condition, message) {
  if (!condition) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
}

function printBytes(bytes) {
  if (bytes > 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`;
  if (bytes > 1_000) return `${(bytes / 1_000).toFixed(2)} KB`;
  return `${bytes} B`;
}

function verifyOutputs() {
  const outputs = [
    'index.js',
    'index.min.js',
    'index.cjs',
    'index.min.cjs',
    'index.umd.js',
    'index.umd.min.js',
    'index.d.ts'
  ];
  outputs.forEach(rel => {
    const file = path.join(DIST, rel);
    check(exists(file), `Missing dist artifact: ${rel}`);
  });

  // License banner checks - verify that all main output files have proper headers
  const filesWithLicenseBanner = [
    'index.js',
    'index.min.js',
    'index.cjs',
    'index.min.cjs',
    'index.umd.js',
    'index.umd.min.js'
  ];
  
  filesWithLicenseBanner.forEach(rel => {
    const file = path.join(DIST, rel);
    const content = fs.readFileSync(file, 'utf8');
    
    // Verify the file starts with a comment block containing the banner
    check(
      content.trimStart().startsWith('/*!'),
      `License banner missing in dist/${rel} (should start with /*! comment)`
    );
  });

  // Retired entry points must not reach the published package
  ['slug', 'webgl-vector', 'webgpu-vector', 'core', 'hyphenation', 'utils'].forEach(
    rel => check(!exists(path.join(DIST, rel)), `Stale dist folder: ${rel}`)
  );

  check(
    /export \{[^}]*\bpackSlugData\b/.test(
      fs.readFileSync(path.join(DIST, 'vector/core/index.js'), 'utf8')
    ),
    'dist/vector/core does not export packSlugData'
  );

  // harfbuzzjs is patched at build time (scripts/harfbuzzPlugin.mjs); the
  // bundles must not start HarfBuzz by themselves or reach for Node built-ins
  ['index.js', 'index.cjs', 'index.umd.js'].forEach(rel => {
    const content = fs.readFileSync(path.join(DIST, rel), 'utf8');
    check(
      !content.includes('init(await createHarfBuzz())'),
      `dist/${rel} still auto-starts HarfBuzz`
    );
    check(
      !/(require|import)\(["'](node:)?(module|fs|path|url)["']\)/.test(content),
      `dist/${rel} references Node built-ins`
    );
  });

  // Print sizes
  const filesToReport = ['index.min.js', 'index.umd.min.js', 'index.min.cjs'];
  console.log('Artifacts:');
  filesToReport.forEach(rel => {
    const file = path.join(DIST, rel);
    console.log(`  ${rel.padEnd(18)} ${printBytes(sizeOf(file))}`);
  });
}

// Shape a line of text with the built bundles, since the test suite runs
// against src and never loads dist
async function verifyShaping() {
  const toArrayBuffer = file => {
    const b = fs.readFileSync(path.join(ROOT, file));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  };
  const wasm = 'node_modules/harfbuzzjs/dist/harfbuzz.wasm';
  const font = 'examples/fonts/NimbusSanL-Reg.woff';

  const bundles = {
    'index.js': await import(pathToFileURL(path.join(DIST, 'index.js')).href),
    'index.cjs': createRequire(import.meta.url)(path.join(DIST, 'index.cjs'))
  };

  for (const [rel, bundle] of Object.entries(bundles)) {
    bundle.Text.setHarfBuzzBuffer(toArrayBuffer(wasm));
    const layout = await bundle.Text.create({
      text: 'Shaping check fi',
      font: toArrayBuffer(font),
      size: 72,
      layout: { width: 2000, align: 'left', direction: 'ltr' }
    });
    const glyphCount = layout.clustersByLine
      .flat()
      .reduce((n, cluster) => n + cluster.glyphs.length, 0);
    check(glyphCount > 0, `dist/${rel} shaped no glyphs`);
  }
}

async function main() {
  const script = 'build';
  const start = Date.now();
  try {
    execSync(`npm run -s ${script}`, { stdio: 'inherit' });
  } catch (e) {
    console.error(`Build failed running ${script}`);
    process.exit(1);
  }
  const durationMs = Date.now() - start;

  verifyOutputs();
  await verifyShaping();

  console.log(`\nBuild succeeded in ${(durationMs / 1000).toFixed(2)}s (${script})`);
}

main();

