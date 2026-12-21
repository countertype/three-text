import { defineConfig } from 'vitest/config';
import { harfbuzzPlugin } from './scripts/harfbuzzPlugin.mjs';

export default defineConfig({
  plugins: [harfbuzzPlugin()],
  test: {
    environment: 'jsdom', // or 'happy-dom'
    globals: true,
    include: ['test/**/*.test.ts'],
    // harfbuzzjs must pass through the plugin above
    server: { deps: { inline: ['harfbuzzjs'] } }
  }
});
