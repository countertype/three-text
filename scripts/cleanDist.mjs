// Clears all build output so files from retired entry points can't be published.
// dist/patterns is generated separately and tracked in git, so it stays.
import { existsSync, readdirSync, rmSync } from 'fs';

if (existsSync('dist')) {
  for (const entry of readdirSync('dist')) {
    if (entry !== 'patterns')
      rmSync(`dist/${entry}`, { recursive: true, force: true });
  }
}
