// Build-time patches for harfbuzzjs 1.x, shared by Rollup and Vitest
//
// The package starts HarfBuzz at import time with its own copy of the wasm.
// three-text starts it later with the wasm the user supplies, so the
// auto-start line is removed and the two functions needed to do it by hand
// are exported under private names

const AUTO_START = 'init(await createHarfBuzz());';
const NODE_REQUIRE =
  'const{createRequire}=await import("module");var require=createRequire(import.meta.url)';

const isHarfBuzzFile = (id, file) =>
  id.replace(/\\/g, '/').split('?')[0].endsWith(`harfbuzzjs/dist/${file}`);

function replaceOrThrow(code, search, replacement, file) {
  if (!code.includes(search)) {
    throw new Error(
      `harfbuzzPlugin: expected text not found in harfbuzzjs/dist/${file}. ` +
        'The installed harfbuzzjs version does not match this plugin'
    );
  }
  return code.split(search).join(replacement);
}

export function harfbuzzPlugin() {
  return {
    name: 'harfbuzz-plugin',
    enforce: 'pre',
    transform(code, id) {
      if (isHarfBuzzFile(id, 'index.mjs')) {
        const patched = replaceOrThrow(code, AUTO_START, '', 'index.mjs');
        return {
          code: `${patched}\nexport { init as __init, createHarfBuzz as __createHarfBuzz };\n`,
          map: null
        };
      }

      if (isHarfBuzzFile(id, 'harfbuzz.js')) {
        // The wasm always arrives as a buffer, so the loader never reads
        // files or needs its own URL. Dropping both keeps Node built-ins
        // and import.meta out of browser, CommonJS and UMD bundles
        let patched = replaceOrThrow(
          code,
          NODE_REQUIRE,
          'var nodeRequire=()=>({})',
          'harfbuzz.js'
        );
        // Bundlers scan for require() calls even when the name is shadowed
        patched = replaceOrThrow(patched, 'require("', 'nodeRequire("', 'harfbuzz.js');
        patched = replaceOrThrow(patched, 'import.meta.url', '""', 'harfbuzz.js');
        return { code: patched, map: null };
      }

      return null;
    }
  };
}
