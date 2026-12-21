import { describe, it, expect } from 'vitest';
import { Tessellator } from '../src/mesh/geometry/Tessellator';
import type { ProcessedGeometry } from '../src/core/types';

const square = (x: number, y: number, size: number, clockwise = false) => {
  const points = [x, y, x + size, y, x + size, y + size, x, y + size];
  if (!clockwise) return points;
  const reversed: number[] = [];
  for (let i = points.length - 2; i >= 0; i -= 2) {
    reversed.push(points[i], points[i + 1]);
  }
  return reversed;
};

// Signed area of each triangle; positive is CCW
const triangleAreas = (geometry: ProcessedGeometry) => {
  const { vertices, indices } = geometry.triangles;
  const areas: number[] = [];
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 2;
    const b = indices[i + 1] * 2;
    const c = indices[i + 2] * 2;
    areas.push(
      ((vertices[b] - vertices[a]) * (vertices[c + 1] - vertices[a + 1]) -
        (vertices[c] - vertices[a]) * (vertices[b + 1] - vertices[a + 1])) /
        2
    );
  }
  return areas;
};

const contourArea = (contour: number[]) => {
  let area = 0;
  for (let i = 0; i < contour.length - 2; i += 2) {
    area += contour[i] * contour[i + 3] - contour[i + 2] * contour[i + 1];
  }
  return area / 2;
};

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe('Tessellator', () => {
  const tessellator = new Tessellator();

  it('merges overlapping contours and returns the merged outline', () => {
    const result = tessellator.processContours(
      [square(0, 0, 10), square(5, 5, 10)],
      true,
      true,
      true
    );

    const areas = triangleAreas(result);
    expect(areas.every((area) => area > 0)).toBe(true);
    expect(sum(areas)).toBeCloseTo(175);

    expect(result.contoursAreBoundary).toBe(true);
    expect(result.contours.length).toBe(1);
    expect(contourArea(result.contours[0])).toBeCloseTo(175);
  });

  it('keeps holes, with the hole outline clockwise', () => {
    const result = tessellator.processContours(
      [square(0, 0, 10), square(2, 2, 6, true)],
      true,
      true,
      true
    );

    expect(sum(triangleAreas(result))).toBeCloseTo(64);

    const outlineAreas = result.contours.map(contourArea).sort((a, b) => a - b);
    expect(outlineAreas.length).toBe(2);
    expect(outlineAreas[0]).toBeCloseTo(-36);
    expect(outlineAreas[1]).toBeCloseTo(100);
  });

  it('returns counter-clockwise triangles for clockwise input', () => {
    for (const removeOverlaps of [true, false]) {
      const result = tessellator.processContours(
        [square(0, 0, 10, true)],
        removeOverlaps,
        false,
        true
      );
      const areas = triangleAreas(result);
      expect(areas.every((area) => area > 0)).toBe(true);
      expect(sum(areas)).toBeCloseTo(100);
    }
  });

  it('closes every outline and shares vertices where contours touch', () => {
    const result = tessellator.processContours(
      [square(0, 0, 10), square(10, 0, 10)],
      true,
      true,
      true
    );

    expect(sum(triangleAreas(result))).toBeCloseTo(200);
    expect(result.triangles.vertices.length / 2).toBe(6);
    expect(sum(result.contours.map(contourArea))).toBeCloseTo(200);
    for (const contour of result.contours) {
      expect(contour[0]).toBe(contour[contour.length - 2]);
      expect(contour[1]).toBe(contour[contour.length - 1]);
    }
  });

  it('returns empty geometry for degenerate input', () => {
    const result = tessellator.processContours([[0, 0, 1, 1]], true, true, true);
    expect(result.triangles.indices.length).toBe(0);
    expect(result.contours.length).toBe(0);
  });
});
