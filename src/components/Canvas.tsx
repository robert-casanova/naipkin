import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, forwardRef } from "react";
import { getStroke } from "perfect-freehand";
import { generateAnswerStrokes, AiStroke } from "../lib/digitStrokes";
import { clusterStrokes, Cluster, BBox, ResolvedAnswer, StrokeData, strokeFP } from "../lib/clustering";

export interface CanvasHandle {
  getBase64(): string;
  getStrokes(): StrokeData[];
  clear(): void;
  removeStrokesByFP(fps: ReadonlySet<string>): void;
}

interface Stroke {
  points: number[][];
  mode: "pen" | "eraser";
  size: number;
}

interface Props {
  tool: "pen" | "eraser";
  strokeSize: number;
  resolvedAnswers: ResolvedAnswer[];
  showClusters: boolean;
  solvedStrokeFPs?: ReadonlySet<string>;
  onStrokeEnd?: (stroke: StrokeData) => void;
}

function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return "";
  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...stroke[0], "Q"],
  );
  d.push("Z");
  return d.join(" ");
}

const Canvas = forwardRef<CanvasHandle, Props>(
  ({ tool, strokeSize, resolvedAnswers, showClusters, solvedStrokeFPs, onStrokeEnd }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [strokes, setStrokes] = useState<Stroke[]>([]);
    const [aiStrokes, setAiStrokes] = useState<AiStroke[]>([]);
    const [currentPoints, setCurrentPoints] = useState<number[][]>([]);
    const isDrawing = useRef(false);
    const [hoveredKey, setHoveredKey] = useState<string | null>(null);
    const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
    const canvasScaleRef = useRef(1);

    // Recompute AI stroke paths whenever resolved answers change
    useEffect(() => {
      if (!resolvedAnswers.length) {
        setAiStrokes([]);
        return;
      }
      const all: AiStroke[] = [];
      for (const ra of resolvedAnswers) {
        all.push(...generateAnswerStrokes(ra.answer, ra.startX, ra.baselineY, ra.fontSize, ra.penSize));
      }
      setAiStrokes(all);
    }, [resolvedAnswers]);

    const redraw = useCallback(
      (
        allStrokes: Stroke[],
        allAiStrokes: AiStroke[],
        livePoints: number[][],
        liveTool: "pen" | "eraser",
        liveSize: number,
      ) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d")!;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#0b0b0b";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (const stroke of allStrokes) {
          const outlinePoints = getStroke(stroke.points, {
            size: stroke.size,
            thinning: 0.5,
            smoothing: 0.5,
            streamline: 0.5,
          });
          const path = new Path2D(getSvgPathFromStroke(outlinePoints));
          ctx.fillStyle = stroke.mode === "eraser" ? "#0b0b0b" : "#ffffff";
          ctx.fill(path);
        }

        if (livePoints.length > 1) {
          const outlinePoints = getStroke(livePoints, {
            size: liveSize,
            thinning: 0.5,
            smoothing: 0.5,
            streamline: 0.5,
          });
          const path = new Path2D(getSvgPathFromStroke(outlinePoints));
          ctx.fillStyle = liveTool === "eraser" ? "#0b0b0b" : "#ffffff";
          ctx.fill(path);
        }

        for (const ai of allAiStrokes) {
          const outlinePoints = getStroke(ai.points, {
            size: ai.size,
            thinning: 0.55,
            smoothing: 0.6,
            streamline: 0.45,
          });
          const path = new Path2D(getSvgPathFromStroke(outlinePoints));
          ctx.fillStyle = "#6c44c5";
          ctx.fill(path);
        }
      },
      [],
    );

    useEffect(() => {
      redraw(strokes, aiStrokes, currentPoints, tool, strokeSize);
    }, [strokes, aiStrokes, currentPoints, tool, strokeSize, redraw]);

    useImperativeHandle(ref, () => ({
      getBase64() {
        return canvasRef.current!.toDataURL("image/png").split(",")[1];
      },
      getStrokes() {
        return strokes.map((s) => ({ points: s.points, mode: s.mode }));
      },
      clear() {
        setStrokes([]);
        setAiStrokes([]);
        setCurrentPoints([]);
      },
      removeStrokesByFP(fps: ReadonlySet<string>) {
        setStrokes(prev => prev.filter(s => !fps.has(strokeFP({ points: s.points, mode: s.mode }))));
      },
    }));

    const onPointerDown = useCallback(
      (e: React.PointerEvent<HTMLCanvasElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        isDrawing.current = true;
        const rect = e.currentTarget.getBoundingClientRect();
        const scaleX = e.currentTarget.width / rect.width;
        const scaleY = e.currentTarget.height / rect.height;
        setCurrentPoints([
          [(e.clientX - rect.left) * scaleX, (e.clientY - rect.top) * scaleY, e.pressure],
        ]);
      },
      [],
    );

    const onPointerMove = useCallback(
      (e: React.PointerEvent<HTMLCanvasElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        if (e.currentTarget.width > 0) canvasScaleRef.current = rect.width / e.currentTarget.width;
        setCursor({ x, y });

        if (!isDrawing.current) return;
        const scaleX = e.currentTarget.width / rect.width;
        const scaleY = e.currentTarget.height / rect.height;
        setCurrentPoints((prev) => [
          ...prev,
          [x * scaleX, y * scaleY, e.pressure],
        ]);
      },
      [strokeSize],
    );

    const debugClusters = useMemo<Cluster[]>(() => {
      const allPenStrokes = strokes.map((s) => ({ points: s.points, mode: s.mode }));
      const unsolvedStrokes = allPenStrokes.filter((s) => !solvedStrokeFPs?.has(strokeFP(s)));
      return clusterStrokes(unsolvedStrokes, allPenStrokes);
    }, [strokes, solvedStrokeFPs]);

    const onPointerUp = useCallback(() => {
      if (!isDrawing.current) return;
      isDrawing.current = false;
      setCurrentPoints((pts) => {
        if (pts.length > 0) {
          setStrokes((prev) => [...prev, { points: pts, mode: tool, size: strokeSize }]);
          setTimeout(() => onStrokeEnd?.({ points: pts, mode: tool }), 0);
        }
        return [];
      });
    }, [tool, strokeSize, onStrokeEnd]);

    return (
      <div style={{ position: "relative", width: "100%", height: "100%" }}>
        <canvas
          ref={canvasRef}
          width={1800}
          height={1200}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => { onPointerUp(); setCursor(null); }}
          style={{
            width: "100%",
            height: "100%",
            display: "block",
            cursor: "none",
            touchAction: "none",
          }}
        />
        {cursor && (
          <div style={{
            position: "absolute",
            left: cursor.x,
            top: cursor.y,
            width: strokeSize * canvasScaleRef.current,
            height: strokeSize * canvasScaleRef.current,
            borderRadius: "50%",
            background: "rgba(255,255,255,0.75)",
            transform: "translate(-50%, -50%)",
            pointerEvents: "none",
          }} />
        )}
        {showClusters && (debugClusters.length > 0 || resolvedAnswers.length > 0) && (
          <svg
            viewBox="0 0 1800 1200"
            preserveAspectRatio="none"
            style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none" }}
          >
            {/* Unsolved clusters — hoverable, shows stroke count */}
            {debugClusters.map((c, i) => {
              const pad = 8;
              const x = c.bbox.minX - pad, y = c.bbox.minY - pad;
              const w = c.bbox.maxX - c.bbox.minX + pad * 2, h = c.bbox.maxY - c.bbox.minY + pad * 2;
              const key = `unsolved-${i}`;
              const isHovered = hoveredKey === key;
              const label = `${c.strokes.length} strokes`;
              const labelW = Math.max(label.length * 14 + 20, 60);
              return (
                <g key={key} style={{ pointerEvents: "all", cursor: "default" }}
                  onMouseEnter={() => setHoveredKey(key)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  <rect x={x} y={y} width={w} height={h} fill="rgba(230,120,0,0.06)" stroke="#e67e00" strokeWidth="2" strokeDasharray="8 5" rx="4" />
                  {isHovered && (
                    <g>
                      <rect x={x} y={y - 38} width={labelW} height={30} fill="#e67e00" rx="4" />
                      <text x={x + 10} y={y - 16} fill="#ffffff" fontSize="18" fontWeight="bold" fontFamily="monospace">{label}</text>
                    </g>
                  )}
                </g>
              );
            })}
            {/* Solved clusters — hoverable, shows interpreted equation */}
            {resolvedAnswers.map((ra, i) => {
              const pad = 8;
              const bx = ra.clusterBBox;
              const x = bx.minX - pad, y = bx.minY - pad;
              const w = bx.maxX - bx.minX + pad * 2, h = bx.maxY - bx.minY + pad * 2;
              const isHovered = hoveredKey === ra.clusterKey;
              const label = ra.equation ?? ra.answer ?? "?";
              const labelW = Math.max(label.length * 16 + 20, 60);
              return (
                <g key={`solved-${i}`} style={{ pointerEvents: "all", cursor: "default" }}
                  onMouseEnter={() => setHoveredKey(ra.clusterKey)}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  <rect x={x} y={y} width={w} height={h}
                    fill={isHovered ? "rgba(108,68,197,0.1)" : "rgba(108,68,197,0.04)"}
                    stroke="#6c44c5" strokeWidth="2.5" strokeDasharray="8 5" rx="4" />
                  {isHovered && (
                    <g>
                      <rect x={x} y={y - 40} width={labelW} height={32} fill="#6c44c5" rx="4" />
                      <text x={x + 10} y={y - 16} fill="#ffffff" fontSize="20" fontWeight="bold" fontFamily="monospace">{label}</text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    );
  },
);


Canvas.displayName = "Canvas";
export default Canvas;
