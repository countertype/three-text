# Changelog

## [0.7.1] - 2026-12-21

### Fixed

- Vector text edges were drawn too dark on three of the four Slug paths (`three-text/vector/webgl`, `three-text/vector/webgpu`, and the Three.js GLSL fallback). The shader outputs premultiplied alpha but was blended as straight alpha, so partial coverage was applied twice. Edges now render at their correct weight, matching the Three.js TSL path, which was already correct. If you use the exported Slug shader strings with your own pipeline, blend with `one, one-minus-src-alpha`
- `adaptiveSupersampling` on `three-text/vector/webgl` failed to compile; the `#define` was placed before the shader's `#version` line

## [0.7.0] - 2026-12-20

### Breaking

- Updated `harfbuzzjs` from 0.4.15 to 1.6.4. The WASM file you serve must be replaced: copy `node_modules/harfbuzzjs/dist/harfbuzz.wasm` over your existing copy (for example `cp node_modules/harfbuzzjs/dist/harfbuzz.wasm public/hb/hb.wasm`). The old `hb.wasm` no longer works, and initialization now fails with a message saying so. `Text.setHarfBuzzPath` and `Text.setHarfBuzzBuffer` are unchanged

### Added

- `packSlugData` and its shape types are exported from `three-text/vector/core` for packing your own quadratic shapes

### Changed

- Mesh triangulation and overlap removal use `triangulator` in place of `libtess-ts`. Filled area and triangle winding are unchanged; vertex counts are slightly lower and zero-area triangles are no longer emitted
- Updated build and test tooling (Rollup 4, TypeScript 6, Vitest 5)

### Fixed

- Published packages no longer include leftover build output from retired entry points (`dist/slug`, `dist/webgl-vector`, `dist/webgpu-vector`, `dist/core`, `dist/hyphenation`, `dist/utils`). These were not reachable through the package exports; the copy of the Slug packer in `dist/slug` was outdated and could draw cut lines through glyphs if imported by path
- `packSlugData` throws when given more than 16384 shapes, where 16-bit indices previously wrapped

## [0.6.5] - 2026-07-03

### Changed

- Simplified mesh layout internals; text measurement memoization retained

### Fixed

- p5 geometry conversion handles empty text when `createVector` is unavailable

## [0.6.4] - 2026-07-03

### Added

- Optional `key` on `SlugShape`: shapes sharing a key store curve/band texels once, so texture size scales with unique glyphs instead of glyph count

### Changed

- Vector text builds up to 20x faster: slug texels packed per unique glyph, band texture allocated at exact size
- Mesh layout 30-45% faster: text measurements memoized per layout, monomorphic line-break items, reduced hot-loop allocation
- Hyphenation tries converted to charCode-keyed Maps with per-word memoization

### Fixed

- `dispose()` on the three adapter releases the `BufferGeometry` (GPU memory grew on repeated updates)
- WebGPU adapter honors `Uint16Array` indices and 4-byte buffer size alignment
- Extruder edge keys collided past 65,535 vertices per tessellation

## [0.6.3] - 2026-06-03

### Fixed

- Fix mesh depth occlusion in examples
- Expose `setColor(r, g, b)` on `VectorTextResult`

## [0.6.2] - 2026-05-21

### Fixed

- Security: updated dependencies via `npm audit fix` (follow-redirects, postcss, vite, ws)

## [0.6.1] - 2026-04-02

### Fixed

- Pack curve data in glyph-local coordinates

## [0.6.0] - 2026-04-02

### Breaking changes

- Vector rendering switched from Loop-Blinn stencil fill to the Slug algorithm — `Text.create()` from `three-text/vector` now returns `result.group` (a `THREE.Group`) ready for `scene.add()`, no separate mesh creation needed
- `three-text/vector/webgl` and `three-text/vector/webgpu` now use Slug (were Loop-Blinn stencil renderers)
- Removed `vectorMode` option from `TextOptions`
- Vector mode requires `WebGPURenderer` or a renderer supporting `MeshBasicNodeMaterial` (Three.js r170+)

### Added

- Slug per-fragment curve evaluation for vector text — handles variable font self-intersections correctly via winding number computation
- `result.mesh` exposed on `VectorTextResult` for direct material access (e.g. setting `positionNode` for TSL animations)
- `result.gpuData` exposed on `VectorTextResult` for raw WebGL/WebGPU renderer consumption
- `glyphCenter` and `glyphIndex` vertex attributes on vector meshes for TSL animation compatibility
- `positionNode` prop on `three-text/vector/react` component
- Geometry auto-centered in `Text.create()` — no manual bounding box centering needed

### Changed

- `three-text/vector/react` simplified — uses `Text.create()` internally, no longer imports `createSlugTSLMesh`
- `examples/index-webgl.html` is now mesh-only (vector mode was Loop-Blinn specific)

### Removed
- `loopBlinnTSL.ts`, `core.ts`, and associated rollup configs

## [0.5.2] - 2026-04-01

### Fixed

- Font cache no longer destroyed when one text instance unmounts while another is still using it
- React adapters use incremental `update()` instead of full rebuilds on prop changes — layout tweaks like width are now as fast as the imperative API

## [0.5.0] - 2026-04-01

### Changed

- License changed from AGPL-3.0 to MIT

### Breaking changes

- Removed hyphenation patterns for Czech, Indonesian, Macedonian, and Serbian due to incompatible licensing

## [0.4.12] - 2026-03-31

### Added

- Resolution-independent vector text rendering via Loop-Blinn curve evaluation with Kokojima et al. stencil filling
- New entry points: `three-text/vector`, `three-text/vector/webgl`, `three-text/vector/webgpu`
- `createVectorMeshes()` TSL adapter for Loop-Blinn rendering on `WebGPURenderer` (Three.js r170+)
- Per-glyph vertex attributes for vector text (`perGlyphAttributes: true`) with `glyphRanges` for per-glyph draw control
- React Three Fiber components: `three-text/mesh/react` and `three-text/vector/react`
- New examples: `webgl-vector.html`, `webgpu-vector.html`
- Main demo (`examples/index.html`) uses `WebGPURenderer` with TSL node materials; WebGL variant at `index-webgl.html`

### Changed

- Refactored source layout: mesh geometry code moved from `src/core/` to `src/mesh/`, vector code lives under `src/vector/`
- Core `Text` module now returns a `TextLayoutHandle` separating layout from geometry, enabling tree-shakeable mesh vs vector paths

### Deprecated

- `three-text/three`, `three-text/webgl`, `three-text/webgpu`, `three-text/p5` — use `three-text/mesh/*` equivalents
- `DrawCallbacks` generalized via `GlyphDrawCollector` interface to support both mesh and vector outline collection

## [0.4.11] - 2026-02-12

### Performance

- `Polygonizer`:
  - Rewrite adaptive subdivision as module-level functions with precomputed tolerances, eliminating instance property lookups and `this` dispatch from the recursive hot path
  - Replace `atan2` angle checks with equivalent cross/dot product comparisons
  - Split cubic level-0 subdivision into a separate entry point to remove a branch from the recursive path
- `PathOptimizer`:
  - Replace object-based linked list and generic `MinHeap` with flat typed arrays (`Float64Array`/`Int32Array`) and an inlined binary min-heap with index-based position map
  - Reuse scratch buffers across calls
- Remove `MinHeap` utility

### Changed

- Disable Visvalingam-Whyatt simplification by default in examples. After fixing AGG, V-W removes very few points from AGG's adaptive output at additional cost. The option remains available in the GUI, but it may be on the path to deprecation

## [0.4.10] - 2026-02-12

### Changed

- Migrated from `libtess.js` to `libtess-ts` for tessellation (same algorithm, 15-30% faster)
- Updated `woff-lib` to 0.0.3

## [0.4.9] - 2026-02-04

### Fixed

- UMD build now uses Three.js adapter (returns `geometry` property instead of raw arrays)

### Changed

- Switched from `woff2-decode` to `woff-lib` for WOFF2 support (same API, new package)

## [0.4.8] - 2026-02-03

### Changed

- Update `woff2-decode` to 0.3.0 (renamed `decode` to `woff2Decode`, now uses `brotli-lib`)

## [0.4.7] - 2026-02-02

### Changed

- WOFF2 decoder accepts async functions (for `woff2-decode` 0.2.0 with native `DecompressionStream` support)

## [0.4.6] - 2026-02-01

### Added

- Optional WOFF2 font support via `woff2-decode`

## [0.4.5] - 2026-01-26

### Fixed

- HarfBuzz/font loading: complete fetch -> fs fallback for hybrid runtimes and note in README

## [0.4.4] - 2026-01-18

### Fixed

- `Extruder`: Fix side walls when contours are not from the boundary pass (regression in 0.4.3)
- `LineBreak`: Avoid breaking long hyphenated tokens at the hyphen when using break-all behavior

## [0.4.3] - 2026-01-18

### Performance

- `GlyphGeometryBuilder`
  - Faster instanced buffer packing
  - Reuse task and overlap buffers to reduce allocations
  - Tessellate overlap clusters from contours to avoid `Vec2` copies
- `BoundaryClusterer`: Reuse position vectors during clustering

### Added

- Overlap stress benchmark for `Text.create`

## [0.4.2] - 2026-01-17

### Performance

- `LineBreak`: Store cumulative widths in break nodes instead of prefix sum arrays

### Added

- `LineBreak` tests and benchmarks

## [0.4.1] - 2026-01-10

### Fixed

- HarfBuzz init: fixed `ReferenceError: __dirname is not defined` in hybrid runtimes like NW.js when evaluating the ESM build

## [0.4.0] - 2026-01-03

### Breaking changes

- Removed `colinearEnabled`, `colinearThreshold`, `minSegmentLength` from `GeometryOptimizationOptions`
- Geometry optimization is now solely Visvalingam-Whyatt simplification

### Added

- `curveSteps` option for fixed-step De Casteljau curve polygonization; overrides adaptive `curveFidelity` when set

## [0.3.5] - 2025-12-30

### Fixed

- `GlyphGeometryBuilder`:
  - Clustering cache fixes glyph positions; a regression caused incorrect overlap groups when positioning changed between renders
  - Colored glyphs now get proper overlap removal by keeping colored and non-colored glyphs in separate sub-clusters

## [0.3.4] - 2025-12-30

### Fixed

- `LineBreak`:
  - Corrected badness formula and node deactivation logic
  - Fitness class calculation

### Changed

- `scripts/convertPatterns.js`: Extract hyphenmin values from .tex files

### Removed

- `looseness` parameter

## [0.3.3] - 2025-12-27

### Fixed

- `coloredRanges[].bounds` being populated correctly

### Performance

- More `byCharRange` improvements

## [0.3.2] - 2025-12-27

### Performance

- `FontMetadataExtractor`: Faster font loading via shared table directory parsing, name table indexing, and deferred string conversion
- `WoffConverter`: Faster WOFF decompression via parallel table decompression
- `TextShaper`: Char code whitespace check, cached character lookups, cached CJK status between glyph iterations
- `Text`: Lazy-cached `query()` for faster repeated calls; faster `byCharRange` coloring

## [0.3.1] - 2025-12-27

### Breaking changes

- Removed `maxCacheSizeMB` option (was non-functional after 0.3.0 LRU removal)

### Fixed

- Minified builds: public API properties no longer mangled

## [0.3.0] - 2025-12-26

### Breaking changes

- `import 'three-text'` now points to Three.js adapter (was core library). Use `import 'three-text/core'` for core library. (`import 'three-text/three'` still works)
- `getCacheStatistics()` → `getCacheSize()` (returns number instead of stats object)
- `separateGlyphsWithAttributes` renamed to `perGlyphAttributes`

### Added

- `perGlyphAttributes` now includes `glyphProgress` (0..1 along text run) and `glyphBaselineY` for spline effects

### Performance

- Faster geometry generation
- `Extruder`: Integer bit-packing, consolidated edge tracking, optimized flat case
- `GlyphGeometryBuilder`: Merged scaling into vertex write pass, eliminating separate scaling loop
- `Cache`: Replaced LRU with simple Map wrapper

## [0.2.19] - 2025-12-23

### Fixed

- Subpath imports (e.g., `three-text/three/react`) now resolve correctly in CJS
- `package.json` exports mapping for `patterns/*` fixed for Node compatibility
- `TextOptions.font` is now required in types (was already required at runtime)
- `getCacheStatistics()` return type properly typed
- `TextGeometryInfo.stats` shape corrected
- Prettier

### Added

- `@webgpu/types` devDependency

## [0.2.18] - 2025-12-23

### Fixed

- `Extruder`: Side walls now derive from cap boundary edges rather than contour traversal, fixing missing walls in TTF fonts with inconsistent winding (this came up with a Latin/CJK font, I think I got lucky that it wasn't already a problem)

## [0.2.17] - 2025-12-22

### Fixed

- `Text`: `maxCacheSizeMB` now correctly configures the per-instance glyph cache size (was previously being dropped before geometry creation)
- `Tessellator`: Fixed extrusion side walls on complex TTF glyphs (e.g., Chinese characters) by normalizing contour winding before extrusion
- `Extruder`: Merge front and back cap vertex generation into single loop

### Performance

- `TextMeasurer`: Added batched width measurement for CJK text to reduce HarfBuzz shaping calls from N to 1 per segment
- `GlyphGeometryBuilder`: Two-pass approach (plan then allocate/fill) replaces dynamic array resizing
- `TextShaper`: Replaced `Vec3` allocations with direct number variables in per-glyph hot loop
- `GlyphGeometryBuilder`: Removed `Vec3` allocations in `createGlyphInfo` calls
- `fontFeatures`: Memoized feature string conversion to avoid repeated object-to-string transformations
- `PathOptimizer` and `GlyphContourCollector`: Removed unnecessary array copies in path processing
- `LineBreak`: Lazy computation of CJK glue parameters to avoid unnecessary measurement calls for non-CJK text

### Added

- Individual benchmark scripts for tessellator, extruder, and text layout components in `bench/` directory

## [0.2.16] - 2025-12-22

### Fixed

- `Extruder`: Corrected cap normals and triangle winding. Extruded geometry now has outward-facing normals that match triangle orientation
- `WebGPU` adapter: Return `indexFormat` from `createWebGPUBuffers` (was causing runtime error)
- Examples and demos: Updated material configuration to use `DoubleSide` for flat text (`depth: 0`) and `FrontSide` for extruded text
- Examples: Updated lighting directions to match corrected normals

### Notes

- Geometry now follows standard conventions: front-facing triangles are counter-clockwise with outward normals
- If you wrote custom shaders that manually flip normals, you may want to remove those workarounds
- p5.js adapter flips Y axis (p5 uses +Y up) but preserves Z. The `directionalLight(r,g,b,x,y,z)` parameters specify light source location, which p5 negates internally to get light ray direction

## [0.2.15] - 2025-12-21

### Fixed

Normal direction fixed for depth=0

## [0.2.14] - 2025-12-21

### Fixed

- Cache keys now include `curveFidelity` and `geometryOptimization` config to prevent incorrect geometry reuse when options change
- HarfBuzz draw callbacks now shared per module to eliminate WASM function pointer leaks
- React Three Fiber component lifecycle: material disposal now only on unmount, geometry disposal on cancellation
- React Three Fiber `vertexColors` prop now correctly applied to default material
- Extruder depth consistency: side walls now use the same back-face Z clamp for very small depths
- Letter spacing: removed trailing spacing accumulation at line ends to match placement with measurement
- Empty line index bookkeeping when width is undefined
- TrueType Collection (TTC) fonts now properly rejected (only TTF/OTF/WOFF supported)
- Hyphenation pattern loading now validates language codes against safe allowlist
- `LRUCache`: Fixed linked-list invariant where head node's `prev` reference was not cleared, preventing potential corruption during eviction
- `PerformanceLogger`: Fixed nested timing support by using unique timer keys per start operation
- `WebGPU` adapter: Fixed interface to use `indexCount` instead of incorrect `vertexCount` property

### Performance

- `GlyphGeometryBuilder`: Use pre-allocated typed arrays instead of `number[].push()`
- `Extruder`: Pre-compute buffer sizes and write directly to typed arrays
- `Polygonizer` and `PathOptimizer`: Calculate angles using `atan2(cross, dot)` instead of two `atan2()` calls
- `TextRangeQuery`: Bounds calculation uses scalar min/max instead of allocating `Box3` per glyph
- Contour, word, and clustering caches now shared across `Text.create()` calls
- Font ID generation now stable across calls
- `updatePlaneBounds()` uses direct min/max comparisons

### Changed

- `Text.create()` return type simplified to named `TextHandle` interface
- Terser configuration: enabled property mangling (with reserved public API list), 3 compression passes, unsafe optimizations, toplevel mangling
- Cache implementation unified on `utils/LRUCache`
- `GlyphCache.ts` removed, functionality consolidated to `sharedCaches.ts` and `types.ts`
- Cache statistics shape changed to `CacheStats`
- Font table directory parsing extracted to shared `parseTableDirectory()` helper
- Depth clamping now applied consistently in layout preparation and extrusion
- Font cache memory-based eviction policy can now be configured via `Text.setMaxFontCacheMemoryMB()`)

### Added

- Internal benchmark tooling in `bench/` directory
- Text and background color pickers in all examples (ESM, UMD, React Three Fiber)
- `Text.setMaxFontCacheMemoryMB()` to configure font cache memory limit

## [0.2.13]

### Changed

- Improved glyph caching strategy for clusters

## [0.2.12] - 2025-12-14

### Fixed

- Fixed selective text coloring (`byText`, `byCharRange`) potentially coloring adjacent punctuation when letters overlap

### Changed

- Migrated to `@types/libtess` package from DefinitelyTyped after contributing type definitions upstream

## [0.2.11] - 2025-12-08

### Fixed

- `LineBreak.ts`: Default short line detection threshold increased from 50% to 70% for better balance

## [0.2.10] - 2025-12-08

### Fixed

- `LineBreak.ts`: Fixed demerit logic that was causing poor breakpoint selection

## [0.2.9] - 2025-12-07

### Added

- `Text.create()` now returns an object with an `.update()` method for regenerating text geometry with different options

### Changed

- Example demos now use `.update()`
- Improved demo rendering
- Word cache now uses LRU eviction to prevent unbounded memory growth with dynamic text

### Fixed

- Fixed typo in vectors.ts comment
- Removed unnecessary defensive check in update method
- `LineBreak.ts`: improvements to emergency stretch, threshold handling, and minimum demerits tracking

## [0.2.8] - 2025-12-04

### Added

- Chinese, Japanese, Korean (CJK) now have character-level line breaking / inter-character glue. No breaks before closing punctuation or after opening punctuation
- Mixed script support (automatic switching between CJK and word-based scripts)
- Added `shortLineThreshold` parameter to customize short line detection (default: 0.5)

### Changed

- Hyphenation now on-demand (second pass only if first pass fails)
- Short line detection now checks all lines (not just those with 3 or fewer words)
- Short line detection threshold reduced from 75% to 50% for better balance
- Renamed `disableSingleWordDetection` option to `disableShortLineDetection`

## [0.2.7] - 2025-12-01

### Added

- Polygonized contour cache
- Generic LRU cache in `src/utils/LRUCache.ts`
- Integration tests with real HarfBuzz and fonts
- `npm run benchmark` command for performance measurement

## [0.2.6] - 2025-12-01

### Added

- Added support for OpenType features via `fontFeatures` option in `TextOptions`
- Added `fontFeatures` helper to validate and format feature tags for HarfBuzz

### Changed

- `DebugLogger.ts` has become `Logger.ts` and `debugLogger` is now `logger`
- Optimized font metadata parsing (2x faster) by using integer tag comparisons instead of string decoding

## [0.2.5] - 2025-11-30

### Fixed

- Letter spacing now correctly accounts for trailing spacing in width measurements

## [0.2.4] - 2025-11-26

### Changed

- Switched from `tess2-ts` to `libtess` - submitting type defitinitions to `@types` is a TODO

## [0.2.3] - 2025-11-26

### Fixed

- Three.js adapter now uses `Uint32BufferAttribute` for indices

### Changed

- Examples display render timing showing total time for `Text.create()` call
- Vertex colors are now optional - only added when explicitly provided

## [0.2.2] - 2025-11-24

### Changed

- p5.js adapter now hooks into p5's preload system with `loadThreeTextShaper()` and `loadThreeTextFont()`
- `createThreeTextGeometry()` returns object with `geometry`, `planeBounds`, and `glyphs`
- p5 example tries to stay closer to p5 patterns

## [0.2.1] - 2025-11-24

### Fixed

- Normal vectors are no longer scaled
- Front face normals now point towards viewer

## [0.2.0] - 2025-11-24

### Breaking Changes

**Import paths have changed.** The library is now framework-agnostic with separate adapters:

```javascript
// OLD (v0.1.x)
import { Text } from 'three-text';
import { ThreeText } from 'three-text/react';

// NEW (v0.2.x)
import { Text } from 'three-text/three';
import { Text } from 'three-text/three/react';
```

**Core API changes:**
- Core (`three-text`) now returns raw arrays (`vertices`, `normals`, `indices`)
- Three.js adapter (`three-text/three`) returns `BufferGeometry` (same as before)

### Added

- Framework-agnostic core (zero Three.js dependencies)
- WebGL adapter (`three-text/webgl`)
- WebGPU adapter (`three-text/webgpu`)
- p5.js adapter (`three-text/p5`)
- Custom Vec2, Vec3, Box3Core classes
- Examples for WebGL, WebGPU, and p5.js

### Changed

- React component moved to `three-text/three/react`
- Core returns raw typed arrays instead of BufferGeometry
- All core files use custom vector classes instead of Three.js types

### Fixed

- Build system supports multiple entry points
- TypeScript definitions for all adapters

## [0.1.1] - 2025-11-23

### Fixed

- Numeric map keys
- Removed double curve length calculation

## [0.1.0] - 2025-11-23

Initial alpha release
