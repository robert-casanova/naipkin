import { measureAnswerWidth } from "./digitStrokes";

export interface StrokeData {
  points: number[][];
  mode: "pen" | "eraser";
}

export interface BBox {
  minX: number; maxX: number;
  minY: number; maxY: number;
  centerX: number; centerY: number;
}

export interface Cluster {
  bbox: BBox;
  strokes: StrokeData[];
}

export interface ResolvedAnswer {
  answer: string;
  equation: string | null;
  startX: number;
  baselineY: number;
  fontSize: number;
  penSize: number;
  clusterKey: string;
  clusterCenterX: number;
  clusterCenterY: number;
  clusterBBox: BBox;
}

function strokeBBox(stroke: StrokeData): BBox | null {
  if (!stroke.points.length) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of stroke.points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY, centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 };
}

function mergeBBoxes(a: BBox, b: BBox): BBox {
  const minX = Math.min(a.minX, b.minX);
  const maxX = Math.max(a.maxX, b.maxX);
  const minY = Math.min(a.minY, b.minY);
  const maxY = Math.max(a.maxY, b.maxY);
  return { minX, maxX, minY, maxY, centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 };
}

// Returns true if the cluster contains a long thin horizontal bar in the bottom portion —
// the structural marker for column arithmetic. Uses an absolute floor on stroke height
// so the check works on small (single-row) clusters before rows are merged in.
function clusterHasUnderlineBar(cluster: Cluster): boolean {
  const { bbox, strokes } = cluster;
  const clusterWidth = bbox.maxX - bbox.minX;
  const clusterHeight = bbox.maxY - bbox.minY;
  for (const stroke of strokes) {
    const sb = strokeBBox(stroke);
    if (!sb) continue;
    const sw = sb.maxX - sb.minX;
    const sh = sb.maxY - sb.minY;
    const isWideAndThin = sw > clusterWidth * 0.35 && sh < Math.max(30, clusterHeight * 0.12);
    const startsLeft = sb.minX < bbox.minX + clusterWidth * 0.4;
    // When the underline is the only stroke in the cluster, clusterHeight ≈ sh so the
    // "bottom portion" check is trivially false. Accept any wide thin stroke in a flat cluster.
    const inBottomPortion = clusterHeight < 40 || sb.centerY > bbox.minY + clusterHeight * 0.65;
    if (isWideAndThin && startsLeft && inBottomPortion) return true;
  }
  return false;
}

// Stable fingerprint for a stroke based on its endpoints and point count.
// Used to track which strokes belong to already-solved clusters across re-renders.
export function strokeFP(s: StrokeData): string {
  const n = s.points.length;
  if (n === 0) return '';
  const [x0, y0] = s.points[0];
  const [xN, yN] = s.points[n - 1];
  return `${Math.round(x0)},${Math.round(y0)}-${Math.round(xN)},${Math.round(yN)}-${n}`;
}

// referenceStrokes: use all canvas strokes (including solved) to derive charH thresholds,
// so filtering solved strokes out of the clustering pool doesn't artificially lower charH.
export function clusterStrokes(strokes: StrokeData[], referenceStrokes?: StrokeData[]): Cluster[] {
  const pen = strokes.filter((s) => s.mode === "pen");
  if (!pen.length) return [];

  const withBoxes = pen
    .map((s) => ({ s, b: strokeBBox(s) }))
    .filter((x): x is { s: StrokeData; b: BBox } => x.b !== null);

  // Derive merge thresholds from the 60th-percentile stroke height on this canvas.
  // Use referenceStrokes (all strokes) if provided so that filtering solved strokes
  // out of the clustering pool doesn't artificially lower charH.
  const refPen = (referenceStrokes ?? strokes).filter((s) => s.mode === "pen");
  const refBoxes = refPen.map(strokeBBox).filter((b): b is BBox => b !== null);
  const sortedH = refBoxes.map((b) => b.maxY - b.minY).sort((a, b) => a - b);
  const charH = sortedH[Math.floor(sortedH.length * 0.6)] ?? 100;

  // Phase 1: proximity-based merge — keeps vThresh small so separate rows/equations
  // don't accidentally collapse. Column arithmetic rows are joined in Phase 2.
  const vThresh = Math.max(25, charH * 0.2);
  const hThresh = Math.max(120, charH * 2.2);

  const clusters: Cluster[] = withBoxes.map(({ s, b }) => ({ bbox: b, strokes: [s] }));

  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const a = clusters[i].bbox, b = clusters[j].bbox;
        const dx = Math.max(0, Math.max(a.minX, b.minX) - Math.min(a.maxX, b.maxX));
        const dy = Math.max(0, Math.max(a.minY, b.minY) - Math.min(a.maxY, b.maxY));
        if (dx < hThresh && dy < vThresh) {
          clusters[i].bbox = mergeBBoxes(clusters[i].bbox, clusters[j].bbox);
          clusters[i].strokes.push(...clusters[j].strokes);
          clusters.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }

  // Phase 2: underline-driven column arithmetic merge.
  // A cluster with an underline bar signals column arithmetic — absorb every cluster
  // directly above it that shares horizontal overlap and is within charH * 1.5 gap.
  // charH * 1.5 is adaptive (scales with handwriting size) and large enough to bridge
  // typical inter-row spacing without merging unrelated equations rows apart.
  let columnMerged = true;
  while (columnMerged) {
    columnMerged = false;
    outer2: for (let i = 0; i < clusters.length; i++) {
      if (!clusterHasUnderlineBar(clusters[i])) continue;
      const ub = clusters[i].bbox;
      for (let j = 0; j < clusters.length; j++) {
        if (i === j) continue;
        const ob = clusters[j].bbox;
        if (ob.centerY >= ub.centerY) continue; // must be above
        const xOverlap = Math.min(ub.maxX, ob.maxX) - Math.max(ub.minX, ob.minX);
        const minW = Math.min(ub.maxX - ub.minX, ob.maxX - ob.minX);
        if (xOverlap < minW * 0.25) continue; // must share horizontal space
        const gap = Math.max(0, ub.minY - ob.maxY);
        if (gap > charH * 1.5) continue; // must not be from a separate, distant problem
        clusters[i].strokes.push(...clusters[j].strokes);
        clusters[i].bbox = mergeBBoxes(clusters[i].bbox, clusters[j].bbox);
        clusters.splice(j, 1);
        columnMerged = true;
        break outer2;
      }
    }
  }

  return clusters.sort((a, b) => {
    if (Math.abs(a.bbox.centerY - b.bbox.centerY) > 150) return a.bbox.centerY - b.bbox.centerY;
    return a.bbox.centerX - b.bbox.centerX;
  });
}

// Detect placement by looking at the actual strokes in the cluster.
// A long horizontal bar in the bottom portion of the bbox = column equation → "below".
// All other cases → "after" (inline, answer placed after the = sign).
// Note: = sign detection is intentionally omitted here — it's left to Claude's OCR
// so we don't misfire on digit strokes that happen to look like = bars.
export function detectPlacement(cluster: Cluster): "after" | "below" {
  const { bbox, strokes } = cluster;
  const clusterWidth = bbox.maxX - bbox.minX;
  const clusterHeight = bbox.maxY - bbox.minY;

  for (const stroke of strokes) {
    const sb = strokeBBox(stroke);
    if (!sb) continue;
    const sw = sb.maxX - sb.minX;
    const sh = sb.maxY - sb.minY;
    if (
      sw > clusterWidth * 0.35 &&
      sh < Math.max(30, clusterHeight * 0.12) &&
      sb.centerY > bbox.minY + clusterHeight * 0.65 &&
      sb.minX < bbox.minX + clusterWidth * 0.4
    ) {
      return "below";
    }
  }
  return "after";
}

function estimateCharHeight(cluster: Cluster, clusterH: number): number {
  if (clusterH === 0) return 100;
  const { bbox } = cluster;
  const boxes = cluster.strokes.map(strokeBBox).filter((b): b is BBox => b !== null);
  // Exclude structural tall strokes (e.g. radical ticks: very tall relative to their width)
  // and strokes too thin to be characters.
  const validBoxes = boxes.filter((b) => {
    const h = b.maxY - b.minY;
    const w = b.maxX - b.minX;
    return h > clusterH * 0.08 && h <= w * 5;
  });
  if (validBoxes.length === 0) return clusterH;
  const maxH = Math.max(...validBoxes.map((b) => b.maxY - b.minY));
  // Exclude superscript exponents: small strokes in the upper portion of the bbox.
  const digitHeights = validBoxes
    .filter((b) => {
      const h = b.maxY - b.minY;
      const isSuperscript = h < maxH * 0.6 && b.centerY < bbox.minY + clusterH * 0.4;
      return !isSuperscript;
    })
    .map((b) => b.maxY - b.minY);
  if (digitHeights.length === 0) return clusterH;
  const sorted = [...digitHeights].sort((a, b) => a - b);
  // 60th percentile — robust against a few tall outlier strokes (radical ticks drawn as one stroke, etc.)
  return sorted[Math.floor(sorted.length * 0.6)] ?? sorted[sorted.length - 1];
}

export function resolveAnswerPosition(
  cluster: Cluster,
  placement: "after" | "below",
  answer: string,
  penSize: number,
  equation?: string | null,
): ResolvedAnswer {
  const { bbox } = cluster;
  const clusterH = bbox.maxY - bbox.minY;
  const fontSize = Math.max(40, Math.min(260, estimateCharHeight(cluster, clusterH) * 1.1));
  const clusterKey = `${Math.round(bbox.centerX / 80)}_${Math.round(bbox.centerY / 80)}`;

  let startX: number, baselineY: number;
  if (placement === "after") {
    startX = bbox.maxX + fontSize * 0.2;
    // Find where the = sign sits by averaging the rightmost strokes' center Y.
    const strokeBoxes = cluster.strokes.map(strokeBBox).filter((b): b is BBox => b !== null);
    const rightX = bbox.minX + (bbox.maxX - bbox.minX) * 0.7;
    const rightBoxes = strokeBoxes.filter((b) => b.centerX >= rightX);
    const eqCenterY = rightBoxes.length > 0
      ? rightBoxes.reduce((s, b) => s + b.centerY, 0) / rightBoxes.length
      : bbox.centerY;
    baselineY = eqCenterY + fontSize * 0.5;
  } else {
    // Right-align to the digit column — exclude the underline bar, which often
    // extends past the rightmost digit and would push the answer too far right.
    const clusterWidth = bbox.maxX - bbox.minX;
    const digitMaxX = cluster.strokes.reduce((maxX, s) => {
      const sb = strokeBBox(s);
      if (!sb) return maxX;
      const sw = sb.maxX - sb.minX;
      const sh = sb.maxY - sb.minY;
      const isUnderline = sw > clusterWidth * 0.35 && sh < clusterH * 0.12 && sb.centerY > bbox.minY + clusterH * 0.65;
      return isUnderline ? maxX : Math.max(maxX, sb.maxX);
    }, bbox.minX);
    const answerWidth = measureAnswerWidth(answer, fontSize);
    startX = Math.max(bbox.minX, digitMaxX - answerWidth);
    baselineY = bbox.maxY + fontSize * 1.15 + 12;
  }

  const aiPenSize = Math.max(penSize, Math.round(fontSize * 0.12));

  return {
    answer, equation: equation ?? null, startX, baselineY, fontSize, penSize: aiPenSize, clusterKey,
    clusterCenterX: bbox.centerX,
    clusterCenterY: bbox.centerY,
    clusterBBox: bbox,
  };
}

// Uses bbox intersection ratio so dedup holds even when the cluster grows between solves.
export function answersOverlap(a: ResolvedAnswer, b: ResolvedAnswer): boolean {
  const ax = a.clusterBBox, bx = b.clusterBBox;
  const intW = Math.max(0, Math.min(ax.maxX, bx.maxX) - Math.max(ax.minX, bx.minX));
  const intH = Math.max(0, Math.min(ax.maxY, bx.maxY) - Math.max(ax.minY, bx.minY));
  const intersection = intW * intH;
  const areaA = (ax.maxX - ax.minX) * (ax.maxY - ax.minY);
  const areaB = (bx.maxX - bx.minX) * (bx.maxY - bx.minY);
  const smaller = Math.min(areaA, areaB);
  return smaller > 0 && intersection / smaller > 0.25;
}
