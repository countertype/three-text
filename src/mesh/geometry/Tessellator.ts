import type { Path, ProcessedGeometry } from '../../core/types';
import triangulate from 'triangulator';
import { logger } from '../../utils/Logger';
import { perfLogger } from '../../utils/PerformanceLogger';

export class Tessellator {
  public process(
    paths: Path[],
    removeOverlaps: boolean = true,
    isCFF: boolean = false,
    needsExtrusionContours: boolean = true
  ): ProcessedGeometry {
    if (paths.length === 0) {
      return { triangles: { vertices: [], indices: [] }, contours: [] };
    }

    const valid = paths.filter((path) => path.points.length >= 3);
    if (valid.length === 0) {
      return { triangles: { vertices: [], indices: [] }, contours: [] };
    }

    logger.log(
      `Tessellator: removeOverlaps=${removeOverlaps}, processing ${valid.length} paths`
    );

    return this.tessellate(
      valid,
      removeOverlaps,
      isCFF,
      needsExtrusionContours
    );
  }

  public processContours(
    contours: number[][],
    removeOverlaps: boolean = true,
    isCFF: boolean = false,
    needsExtrusionContours: boolean = true
  ): ProcessedGeometry {
    if (contours.length === 0) {
      return { triangles: { vertices: [], indices: [] }, contours: [] };
    }

    return this.tessellateContours(
      contours,
      removeOverlaps,
      isCFF,
      needsExtrusionContours
    );
  }

  private tessellate(
    paths: Path[],
    removeOverlaps: boolean,
    isCFF: boolean,
    needsExtrusionContours: boolean
  ): ProcessedGeometry {
    // TTF outer contours are CW; returned contours are CCW
    const needsWindingReversal = !isCFF && !removeOverlaps;
    return this.run(
      this.pathsToContours(paths, needsWindingReversal),
      removeOverlaps,
      isCFF,
      needsExtrusionContours
    );
  }

  private tessellateContours(
    contours: number[][],
    removeOverlaps: boolean,
    isCFF: boolean,
    needsExtrusionContours: boolean
  ): ProcessedGeometry {
    const needsWindingReversal = !isCFF && !removeOverlaps;
    return this.run(
      needsWindingReversal ? this.reverseContours(contours) : contours,
      removeOverlaps,
      isCFF,
      needsExtrusionContours
    );
  }

  private run(
    contours: number[][],
    removeOverlaps: boolean,
    isCFF: boolean,
    needsExtrusionContours: boolean
  ): ProcessedGeometry {
    logger.log(
      removeOverlaps
        ? 'Triangulation with overlap removal'
        : `Triangulation for ${isCFF ? 'CFF' : 'TTF'}`
    );

    perfLogger.start('Tessellator.triangulationPass', {
      contourCount: contours.length
    });
    const mesh = this.triangulateContours(contours);
    perfLogger.end('Tessellator.triangulationPass');

    if (!mesh) {
      logger.warn('triangulator returned empty result');
      return {
        triangles: { vertices: [], indices: [] },
        contours: removeOverlaps || !needsExtrusionContours ? [] : contours
      };
    }

    let extrusionContours: number[][] = [];
    if (needsExtrusionContours) {
      if (removeOverlaps) {
        perfLogger.start('Tessellator.boundaryPass', {
          contourCount: contours.length
        });
        // Mesh boundary has outer contours CCW and holes CW
        extrusionContours = this.meshBoundary(mesh.vertices, mesh.indices);
        perfLogger.end('Tessellator.boundaryPass');
      } else {
        extrusionContours = contours;
      }
    }

    return {
      triangles: mesh,
      contours: extrusionContours,
      contoursAreBoundary: removeOverlaps
    };
  }

  private pathsToContours(
    paths: Path[],
    reversePoints: boolean = false
  ): number[][] {
    const contours: number[][] = new Array(paths.length);

    for (let p = 0; p < paths.length; p++) {
      const points = paths[p].points;
      const pointCount = points.length;

      // Clipper-style paths can be explicitly closed by repeating the first point at the end
      // Normalize to a single closing vertex for stable side wall generation
      const isClosed =
        pointCount > 1 &&
        points[0].x === points[pointCount - 1].x &&
        points[0].y === points[pointCount - 1].y;
      const end = isClosed ? pointCount - 1 : pointCount;

      // +1 to append a closing vertex
      const contour = new Array((end + 1) * 2);
      let i = 0;

      if (reversePoints) {
        for (let k = end - 1; k >= 0; k--) {
          const pt = points[k];
          contour[i++] = pt.x;
          contour[i++] = pt.y;
        }
      } else {
        for (let k = 0; k < end; k++) {
          const pt = points[k];
          contour[i++] = pt.x;
          contour[i++] = pt.y;
        }
      }

      // Some glyphs omit closePath, leaving gaps in extruded side walls
      if (i >= 2) {
        contour[i++] = contour[0];
        contour[i++] = contour[1];
      }

      contours[p] = contour;
    }

    return contours;
  }

  private reverseContours(contours: number[][]): number[][] {
    const reversed: number[][] = new Array(contours.length);
    for (let i = 0; i < contours.length; i++) {
      reversed[i] = this.reverseContour(contours[i]);
    }
    return reversed;
  }

  private reverseContour(contour: number[]): number[] {
    const len = contour.length;
    if (len === 0) return [];

    const isClosed =
      len >= 4 &&
      contour[0] === contour[len - 2] &&
      contour[1] === contour[len - 1];
    const end = isClosed ? len - 2 : len;
    if (end === 0) return [];

    const reversed = new Array(end + 2);
    let out = 0;
    for (let i = end - 2; i >= 0; i -= 2) {
      reversed[out++] = contour[i];
      reversed[out++] = contour[i + 1];
    }
    if (out >= 2) {
      reversed[out++] = reversed[0];
      reversed[out++] = reversed[1];
    }
    return reversed;
  }

  // Nonzero fill, CCW triangles, coincident vertices merged
  private triangulateContours(
    contours: number[][]
  ): { vertices: number[]; indices: number[] } | null {
    const data: number[] = [];
    const starts: number[] = [];

    for (const contour of contours) {
      let len = contour.length;
      if (
        len >= 4 &&
        contour[0] === contour[len - 2] &&
        contour[1] === contour[len - 1]
      ) {
        len -= 2;
      }
      if (len < 6) continue;
      if (data.length > 0) starts.push(data.length / 2);
      for (let i = 0; i < len; i++) data.push(contour[i]);
    }

    if (data.length < 6) return null;

    const result = triangulate(
      data,
      starts.length > 0 ? starts : null,
      2,
      'nonzero'
    );
    if (!result || result.triangles.length === 0) return null;

    const source = result.vertices;
    const triangles = result.triangles;
    const triLen = triangles.length;

    // Touching contours keep separate indices for the same point, and
    // overlap removal leaves interior points unused
    const remap = new Int32Array(source.length / 2).fill(-1);
    const columns = new Map<number, Map<number, number>>();
    const vertices: number[] = [];
    const indices: number[] = new Array(triLen);

    for (let i = 0; i < triLen; i++) {
      const v = triangles[i];
      let id = remap[v];
      if (id < 0) {
        const x = source[v * 2];
        const y = source[v * 2 + 1];
        let column = columns.get(x);
        if (!column) {
          column = new Map();
          columns.set(x, column);
        }
        const existing = column.get(y);
        if (existing === undefined) {
          id = vertices.length / 2;
          vertices.push(x, y);
          column.set(y, id);
        } else {
          id = existing;
        }
        remap[v] = id;
      }
      indices[i] = id;
    }

    // Triangles follow the input winding for a single contour
    let clockwise = 0;
    let counterClockwise = 0;
    for (let i = 0; i < triLen; i += 3) {
      const cross = this.triangleCross(vertices, indices, i);
      if (cross < 0) clockwise++;
      else if (cross > 0) counterClockwise++;
    }

    if (clockwise > 0) {
      for (let i = 0; i < triLen; i += 3) {
        if (
          counterClockwise === 0 ||
          this.triangleCross(vertices, indices, i) < 0
        ) {
          const b = indices[i + 1];
          indices[i + 1] = indices[i + 2];
          indices[i + 2] = b;
        }
      }
    }

    return { vertices, indices };
  }

  private triangleCross(
    vertices: number[],
    indices: number[],
    offset: number
  ): number {
    const a = indices[offset] * 2;
    const b = indices[offset + 1] * 2;
    const c = indices[offset + 2] * 2;
    return (
      (vertices[b] - vertices[a]) * (vertices[c + 1] - vertices[a + 1]) -
      (vertices[c] - vertices[a]) * (vertices[b + 1] - vertices[a + 1])
    );
  }

  // Closed outlines from the edges that belong to one triangle
  private meshBoundary(vertices: number[], indices: number[]): number[][] {
    const vertexCount = vertices.length / 2;
    const edges = new Map<number, number>();

    for (let i = 0; i < indices.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const a = indices[i + k];
        const b = indices[i + ((k + 1) % 3)];
        if (a === b) continue;

        const reverse = b * vertexCount + a;
        const reverseCount = edges.get(reverse);
        if (reverseCount !== undefined) {
          if (reverseCount === 1) edges.delete(reverse);
          else edges.set(reverse, reverseCount - 1);
        } else {
          const key = a * vertexCount + b;
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
    }

    const outgoing = new Map<number, number[]>();
    for (const [key, count] of edges) {
      const b = key % vertexCount;
      const a = (key - b) / vertexCount;
      let list = outgoing.get(a);
      if (!list) {
        list = [];
        outgoing.set(a, list);
      }
      for (let n = 0; n < count; n++) list.push(b);
    }

    const contours: number[][] = [];
    for (const [start, list] of outgoing) {
      while (list.length > 0) {
        const contour: number[] = [];
        let current = start;
        do {
          const next = outgoing.get(current)?.pop();
          if (next === undefined) break;
          contour.push(vertices[current * 2], vertices[current * 2 + 1]);
          current = next;
        } while (current !== start);

        contour.push(contour[0], contour[1]);
        contours.push(contour);
      }
    }

    return contours;
  }

  // Check if contours need winding normalization via boundary pass
  // Returns false if topology is simple enough to skip the expensive pass
  private needsWindingNormalization(contours: number[][]): boolean {
    if (contours.length === 0) return false;

    // Heuristic 1: Single contour never needs normalization
    if (contours.length === 1) return false;

    // Heuristic 2: All same winding = all outers, no holes
    // Compute signed areas
    let firstSign: number | null = null;
    for (const contour of contours) {
      const area = this.signedArea(contour);
      const sign = area >= 0 ? 1 : -1;

      if (firstSign === null) {
        firstSign = sign;
      } else if (sign !== firstSign) {
        // Mixed winding detected → might have holes or complex topology
        return true;
      }
    }

    // All same winding → simple topology, no normalization needed
    return false;
  }

  // Compute signed area (CCW = positive, CW = negative)
  private signedArea(contour: number[]): number {
    let area = 0;
    const len = contour.length;
    if (len < 6) return 0; // Need at least 3 points

    for (let i = 0; i < len; i += 2) {
      const x1 = contour[i];
      const y1 = contour[i + 1];
      const x2 = contour[(i + 2) % len];
      const y2 = contour[(i + 3) % len];
      area += x1 * y2 - x2 * y1;
    }

    return area / 2;
  }
}
