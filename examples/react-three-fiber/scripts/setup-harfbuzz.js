import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function copyHarfbuzzFiles() {
  try {
    // Must be the same harfbuzzjs version three-text was built with
    const srcFile = require.resolve('harfbuzzjs/dist/harfbuzz.wasm');

    const harfbuzzDest = path.resolve(__dirname, '..', 'public', 'hb');

    if (!fs.existsSync(harfbuzzDest)) {
      fs.mkdirSync(harfbuzzDest, { recursive: true });
    }

    // Only copy WASM file - JS files are bundled with three-text
    fs.copyFileSync(srcFile, path.join(harfbuzzDest, 'hb.wasm'));
    console.log(`Copied harfbuzz.wasm to ${harfbuzzDest}/hb.wasm`);

    console.log(
      'HarfBuzz WASM file copied successfully. (JS files are bundled with three-text)'
    );
  } catch (error) {
    console.error('Error copying HarfBuzz files:', error);
    if (error.code === 'MODULE_NOT_FOUND') {
      console.error(
        'Could not find harfbuzzjs package. Please ensure it is listed as a dependency and installed.'
      );
    }
    process.exit(1);
  }
}

copyHarfbuzzFiles();
