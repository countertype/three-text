import { describe, it, expect } from 'vitest';
import { createWebGLVectorRenderer } from '../src/vector/webgl';
import { packSlugData } from '../src/vector/slug/SlugPacker';

// Stand-in for a WebGL2 context: constants read back as their own names,
// every call succeeds, and the calls of interest are recorded
function fakeGL() {
  const sources: string[] = [];
  const blendCalls: string[][] = [];
  const gl = new Proxy(
    {},
    {
      get(_target, key) {
        if (typeof key !== 'string') return undefined;
        if (key === 'drawingBufferWidth' || key === 'drawingBufferHeight') return 100;
        if (/^[A-Z][A-Z0-9_]*$/.test(key)) return key;
        if (key === 'shaderSource') return (_s: unknown, source: string) => sources.push(source);
        if (key === 'blendFunc') return (...args: string[]) => blendCalls.push(args);
        if (key === 'getShaderParameter' || key === 'getProgramParameter') return () => true;
        return () => ({});
      }
    }
  ) as unknown as WebGL2RenderingContext;
  return { gl, sources, blendCalls };
}

const data = packSlugData([
  {
    curves: [
      { p1: [0, 0], p2: [0.5, 0], p3: [1, 0] },
      { p1: [1, 0], p2: [1, 0.5], p3: [1, 1] },
      { p1: [1, 1], p2: [0.5, 0.5], p3: [0, 0] }
    ],
    bounds: [0, 0, 1, 1]
  }
]);

describe('raw WebGL2 Slug renderer', () => {
  it('keeps #version first when supersampling is enabled', () => {
    const { gl, sources } = fakeGL();
    createWebGLVectorRenderer(gl, { adaptiveSupersampling: true }).setGeometry(data);

    const fragment = sources.find((s) => s.includes('SLUG_ADAPTIVE_SUPERSAMPLE\n'))!;
    const lines = fragment.split('\n');
    expect(lines[0]).toBe('#version 300 es');
    expect(lines[1]).toBe('#define SLUG_ADAPTIVE_SUPERSAMPLE');
  });

  it('leaves the shader unchanged without supersampling', () => {
    const { gl, sources } = fakeGL();
    createWebGLVectorRenderer(gl).setGeometry(data);

    for (const source of sources) {
      expect(source.startsWith('#version 300 es')).toBe(true);
      expect(source).not.toContain('#define SLUG_ADAPTIVE_SUPERSAMPLE\n');
    }
  });

  it('blends the premultiplied shader output without scaling it again', () => {
    const { gl, blendCalls } = fakeGL();
    const renderer = createWebGLVectorRenderer(gl);
    renderer.setGeometry(data);
    renderer.render(new Float32Array(16), new Float32Array([1, 1, 1, 1]));

    expect(blendCalls).toEqual([['ONE', 'ONE_MINUS_SRC_ALPHA']]);
  });
});
