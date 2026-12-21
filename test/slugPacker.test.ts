import { describe, it, expect } from 'vitest';
import { packSlugData } from '../src/vector/slug/SlugPacker';
import type { SlugShape } from '../src/vector/slug/types';

const TEX_WIDTH = 4096;
const BANDS = 16;

// Every curve spans the full bounds, so each band list holds all of them
function denseShape(curveCount: number): SlugShape {
  const curves = [];
  for (let i = 0; i < curveCount; i++) {
    curves.push({
      p1: [0, 0] as [number, number],
      p2: [1, 0.5] as [number, number],
      p3: [0, 1] as [number, number]
    });
  }
  return { curves, bounds: [0, 0, 1, 1] };
}

describe('packSlugData', () => {
  it('keeps each band curve list within one texture row', () => {
    // 32 lists of 300 entries overflow a 4096-texel row several times
    const { bandTexture } = packSlugData([denseShape(300)]);
    expect(bandTexture.height).toBeGreaterThan(1);

    for (let bi = 0; bi < BANDS * 2; bi++) {
      const count = bandTexture.data[bi * 4];
      const offset = bandTexture.data[bi * 4 + 1];
      expect(count).toBe(300);
      expect((offset % TEX_WIDTH) + count).toBeLessThanOrEqual(TEX_WIDTH);
    }
  });

  it('rejects more shapes than 16-bit indices can address', () => {
    const shape = denseShape(1);
    const shapes = new Array<SlugShape>(16385).fill(shape);
    expect(() => packSlugData(shapes)).toThrow(/16384/);
  });
});
