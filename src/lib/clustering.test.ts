import { describe, it, expect } from 'vitest';
import { clusterStrokes, detectPlacement, StrokeData, Cluster } from './clustering';

// Two-point stroke whose bbox is exactly [minX,minY]-[maxX,maxY]
function stroke(minX: number, minY: number, maxX: number, maxY: number, mode: 'pen' | 'eraser' = 'pen'): StrokeData {
  return { points: [[minX, minY], [maxX, maxY]], mode };
}

// Shorthand: four strokes that look like "X op Y =" in a row
function equationRow(x0: number, y0: number, charW = 80, charH = 100, gap = 20): StrokeData[] {
  const col = (n: number) => x0 + n * (charW + gap);
  return [
    stroke(col(0), y0, col(0) + charW, y0 + charH),
    stroke(col(1), y0 + 20, col(1) + charW, y0 + charH - 20),
    stroke(col(2), y0, col(2) + charW, y0 + charH),
    stroke(col(3), y0 + 30, col(3) + charW, y0 + charH - 30),
  ];
}

describe('clusterStrokes', () => {
  it('merges all strokes of a single equation into one cluster', () => {
    const strokes = equationRow(100, 100);
    const clusters = clusterStrokes(strokes);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].strokes).toHaveLength(4);
  });

  it('keeps two horizontally distant equations as separate clusters', () => {
    const eq1 = equationRow(100, 100);
    const eq2 = equationRow(900, 100); // far right
    const clusters = clusterStrokes([...eq1, ...eq2]);
    expect(clusters).toHaveLength(2);
  });

  it('keeps two vertically stacked equations as separate clusters', () => {
    // This is the regression case: "2+4=" at y=100, "2+5=" at y=300
    // They have similar X ranges but should NOT merge after the vThresh fix.
    const eq1 = equationRow(100, 100);
    const eq2 = equationRow(100, 300); // directly below, gap=100 canvas px
    const clusters = clusterStrokes([...eq1, ...eq2]);
    expect(clusters).toHaveLength(2);
  });

  it('merges wide column-addition rows that are closely stacked', () => {
    // Two wide rows (width > charH*1.5=150) with a small vertical gap
    const row1 = stroke(100, 100, 270, 200); // width=170, height=100
    const row2 = stroke(80,  220, 290, 320); // width=210, height=100, gap=20
    const clusters = clusterStrokes([row1, row2]);
    expect(clusters).toHaveLength(1);
  });

  it('ignores eraser strokes when clustering', () => {
    const penStrokes = equationRow(100, 100);
    const eraser = stroke(0, 0, 1800, 1200, 'eraser'); // giant eraser stroke
    const clusters = clusterStrokes([...penStrokes, eraser]);
    expect(clusters).toHaveLength(1);
    expect(clusters[0].strokes.every(s => s.mode === 'pen')).toBe(true);
  });

  it('returns empty array when there are no pen strokes', () => {
    expect(clusterStrokes([])).toHaveLength(0);
    expect(clusterStrokes([stroke(0, 0, 100, 100, 'eraser')])).toHaveLength(0);
  });

  it('sorts clusters left-to-right, top-to-bottom', () => {
    const topLeft     = stroke(100, 100, 200, 200);
    const topRight    = stroke(700, 100, 800, 200);
    const bottomLeft  = stroke(100, 500, 200, 600);
    const clusters = clusterStrokes([bottomLeft, topRight, topLeft]);
    expect(clusters[0].bbox.centerX).toBeLessThan(clusters[1].bbox.centerX); // topLeft < topRight
    expect(clusters[1].bbox.centerY).toBeLessThan(clusters[2].bbox.centerY); // top < bottom
  });
});

describe('detectPlacement', () => {
  function makeCluster(strokes: StrokeData[]): Cluster {
    const allX = strokes.flatMap(s => s.points.map(p => p[0]));
    const allY = strokes.flatMap(s => s.points.map(p => p[1]));
    const minX = Math.min(...allX), maxX = Math.max(...allX);
    const minY = Math.min(...allY), maxY = Math.max(...allY);
    return {
      strokes,
      bbox: { minX, maxX, minY, maxY, centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 },
    };
  }

  it('returns "after" for a normal equation (no wide horizontal bar at bottom)', () => {
    const cluster = makeCluster(equationRow(0, 0));
    expect(detectPlacement(cluster)).toBe('after');
  });

  it('returns "below" when a wide thin bar sits in the bottom third', () => {
    // Cluster spans y=0..200. Bar: spans >35% width, height <12% of 200=24, centerY in bottom 35% (>130).
    const body = stroke(0, 0, 300, 160);
    const bar  = stroke(20, 170, 290, 178); // width=270>105, height=8<24, centerY=174>130
    const cluster = makeCluster([body, bar]);
    expect(detectPlacement(cluster)).toBe('below');
  });
});
