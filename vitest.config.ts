import { defineConfig } from 'vitest/config';
import { harfbuzzPlugin } from './scripts/harfbuzzPlugin.mjs';

// Shader files import as strings, as in rollup.config.js
const shaderPlugin = () => ({
  name: 'shader-string',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    const file = id.split('?')[0];
    if (file.endsWith('.glsl') || file.endsWith('.wgsl')) {
      return { code: `export default ${JSON.stringify(code)};`, map: null };
    }
    return null;
  }
});

export default defineConfig({
  plugins: [harfbuzzPlugin(), shaderPlugin()],
  test: {
    environment: 'jsdom', // or 'happy-dom'
    globals: true,
    include: ['test/**/*.test.ts'],
    // harfbuzzjs must pass through the plugin above
    server: { deps: { inline: ['harfbuzzjs'] } }
  }
});
