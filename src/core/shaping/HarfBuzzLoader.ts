import type {
  HarfBuzzAPI,
  HarfBuzzBlob,
  HarfBuzzBuffer,
  HarfBuzzFace,
  HarfBuzzFont,
  HarfBuzzInstance,
  VariationAxis
} from '../types';
import { loadBinary } from '../../utils/loadBinary';

import {
  Blob,
  Buffer,
  Face,
  Feature,
  Font,
  Variation,
  shape,
  // @ts-expect-error - added by scripts/harfbuzzPlugin.mjs at build time
  __init,
  // @ts-expect-error - added by scripts/harfbuzzPlugin.mjs at build time
  __createHarfBuzz
} from 'harfbuzzjs';

let harfbuzzPromise: Promise<HarfBuzzInstance> | null = null;
let wasmPath: string | null = null;
let wasmBuffer: ArrayBuffer | null = null;

const DIRECTIONS: { [key: string]: number } = {
  ltr: 4,
  rtl: 5,
  ttb: 6,
  btt: 7
};

// hb_glyph_info_t and hb_glyph_position_t are five 32-bit fields each
const GLYPH_STRIDE = 5;
// HB_GLYPH_FLAG_DEFINED
const GLYPH_FLAG_MASK = 0x7;

// Presents harfbuzzjs 1.x through the small interface the rest of the
// library uses. harfbuzzjs frees wasm objects when their wrappers are
// garbage collected, so destroy() has nothing to release
function createApi(hbModule: any): HarfBuzzAPI {
  const exports = hbModule.wasmExports;

  // Buffers are reused, since collection timing would otherwise let wasm
  // memory grow during bursts of shaping calls
  const bufferPool: Buffer[] = [];
  const featureCache = new Map<string, Feature[]>();

  const parseFeatures = (features: string): Feature[] => {
    let parsed = featureCache.get(features);
    if (!parsed) {
      parsed = [];
      for (const part of features.split(',')) {
        const feature = Feature.fromString(part);
        if (feature) parsed.push(feature);
      }
      featureCache.set(features, parsed);
    }
    return parsed;
  };

  const readGlyphs = (buffer: Buffer): any[] => {
    const length = exports.hb_buffer_get_length(buffer.ptr);
    const infos = exports.hb_buffer_get_glyph_infos(buffer.ptr, 0) >> 2;
    const positions = exports.hb_buffer_get_glyph_positions(buffer.ptr, 0) >> 2;
    // Read the views after the calls above; memory growth replaces them
    const u32: Uint32Array = hbModule.HEAPU32;
    const i32: Int32Array = hbModule.HEAP32;

    const glyphs = new Array(length);
    for (let i = 0; i < length; i++) {
      const info = infos + i * GLYPH_STRIDE;
      const position = positions + i * GLYPH_STRIDE;
      glyphs[i] = {
        g: u32[info],
        cl: u32[info + 2],
        ax: positions ? i32[position] : 0,
        ay: positions ? i32[position + 1] : 0,
        dx: positions ? i32[position + 2] : 0,
        dy: positions ? i32[position + 3] : 0,
        flags: u32[info + 1] & GLYPH_FLAG_MASK
      };
    }
    return glyphs;
  };

  return {
    createBlob(data: Uint8Array): HarfBuzzBlob {
      return { handle: new Blob(data), destroy() {} } as HarfBuzzBlob;
    },

    createFace(blob: HarfBuzzBlob, index: number): HarfBuzzFace {
      const face = new Face((blob as any).handle, index);
      return {
        handle: face,
        getAxisInfos() {
          const axes: { [tag: string]: VariationAxis } = {};
          for (const [tag, info] of Object.entries(face.getAxisInfos())) {
            axes[tag] = { min: info.min, default: info.default, max: info.max };
          }
          return axes;
        },
        destroy() {}
      } as HarfBuzzFace;
    },

    createFont(face: HarfBuzzFace): HarfBuzzFont {
      const font = new Font((face as any).handle);
      return {
        handle: font,
        ptr: font.ptr,
        setScale(xScale: number, yScale: number) {
          font.setScale(xScale, yScale);
        },
        setVariations(variations: { [key: string]: number }) {
          font.setVariations(
            Object.entries(variations).map(
              ([tag, value]) => new Variation(tag, value)
            )
          );
        },
        destroy() {}
      } as HarfBuzzFont;
    },

    createBuffer(): HarfBuzzBuffer {
      const buffer = bufferPool.pop() ?? new Buffer();
      let released = false;
      return {
        handle: buffer,
        addText(text: string) {
          buffer.addText(text);
        },
        guessSegmentProperties() {
          buffer.guessSegmentProperties();
        },
        setDirection(direction: string) {
          buffer.setDirection((DIRECTIONS[direction] ?? 0) as any);
        },
        json() {
          return readGlyphs(buffer);
        },
        destroy() {
          if (released) return;
          released = true;
          buffer.reset();
          bufferPool.push(buffer);
        }
      } as HarfBuzzBuffer;
    },

    shape(font: HarfBuzzFont, buffer: HarfBuzzBuffer, features?: string) {
      shape(
        (font as any).handle,
        (buffer as any).handle,
        features ? parseFeatures(features) : undefined
      );
    }
  };
}

export const HarfBuzzLoader = {
  setWasmPath(path: string): void {
    wasmPath = path;
    wasmBuffer = null; // Clear buffer if path is set
    harfbuzzPromise = null;
  },

  setWasmBuffer(buffer: ArrayBuffer): void {
    wasmBuffer = buffer;
    wasmPath = null; // Clear path if buffer is set
    harfbuzzPromise = null;
  },

  async getHarfBuzz(): Promise<HarfBuzzInstance> {
    if (harfbuzzPromise) {
      return harfbuzzPromise;
    }

    harfbuzzPromise = new Promise(async (resolve, reject) => {
      try {
        let wasmBinary: ArrayBuffer;

        if (wasmBuffer) {
          wasmBinary = wasmBuffer;
        } else if (wasmPath) {
          wasmBinary = await loadBinary(wasmPath);
        } else {
          throw new Error(
            'HarfBuzz WASM path or buffer must be set before initialization.'
          );
        }

        let hbModule: any;
        try {
          hbModule = await __createHarfBuzz({
            wasmBinary,
            // Stops the loader from working out a URL for the wasm file
            locateFile: (file: string) => file
          });
          __init(hbModule);
          // A wasm built for another harfbuzzjs version loads but lacks
          // functions this loader calls; fail here with a clear message
          hbModule.stackRestore(hbModule.stackSave());
        } catch (error) {
          throw new Error(
            `${error}. The wasm file may be from a different harfbuzzjs version; ` +
              'copy node_modules/harfbuzzjs/dist/harfbuzz.wasm again'
          );
        }

        const module = {
          addFunction: hbModule.addFunction,
          exports: hbModule.wasmExports,
          removeFunction: hbModule.removeFunction
        };
        resolve({ hb: createApi(hbModule), module });
      } catch (error) {
        reject(new Error(`Failed to initialize HarfBuzz: ${error}`));
      }
    });

    return harfbuzzPromise;
  }
};
