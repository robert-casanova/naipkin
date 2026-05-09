import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { evaluate } from "mathjs";
import Canvas, { CanvasHandle } from "./components/Canvas";
import Toolbar from "./components/Toolbar";
import ApiKeySetup from "./components/ApiKeySetup";
import Settings from "./components/Settings";
import { getApiKey } from "./lib/keychain";
import { solveCanvas } from "./lib/claude";
import { clusterStrokes, detectPlacement, resolveAnswerPosition, answersOverlap, strokeFP, hasEqualSign, ResolvedAnswer, BBox, StrokeData, Cluster } from "./lib/clustering";

type View = "loading" | "setup" | "canvas";

function annotateCanvas(base64: string, clusters: BBox[]): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const offscreen = document.createElement("canvas");
      offscreen.width = img.width;
      offscreen.height = img.height;
      const ctx = offscreen.getContext("2d")!;
      ctx.drawImage(img, 0, 0);

      ctx.lineWidth = 5;
      ctx.font = "bold 36px sans-serif";
      ctx.textBaseline = "bottom";
      clusters.forEach((bbox, i) => {
        const pad = 10;
        ctx.strokeStyle = "#cc0000";
        ctx.strokeRect(bbox.minX - pad, bbox.minY - pad, bbox.maxX - bbox.minX + pad * 2, bbox.maxY - bbox.minY + pad * 2);
        ctx.fillStyle = "#cc0000";
        ctx.fillText(String(i + 1), bbox.minX - pad, bbox.minY - pad - 2);
      });

      resolve(offscreen.toDataURL("image/png").split(",")[1]);
    };
    img.src = `data:image/png;base64,${base64}`;
  });
}

export default function App() {
  const [view, setView] = useState<View>("loading");
  const [apiKey, setApiKey] = useState<string>("");
  const [showSettings, setShowSettings] = useState(false);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [strokeSize, setStrokeSize] = useState(8);
  const [solvingCount, setSolvingCount] = useState(0);
  const [hasPending, setHasPending] = useState(false);
  const [resolvedAnswers, setResolvedAnswers] = useState<ResolvedAnswer[]>([]);
  const [showClusters, setShowClusters] = useState(false);
  const [totalCost, setTotalCost] = useState(0);
  const [maxDecimals, setMaxDecimals] = useState<number>(() => {
    const stored = localStorage.getItem("naipkin-max-decimals");
    return stored !== null ? parseInt(stored) : 2;
  });
  const canvasRef = useRef<CanvasHandle>(null);
  const solvedFPs = useRef(new Set<string>());
  const solvedClusters = useRef(new Map<string, { bbox: BBox; fps: Set<string> }>());
  // Per-cluster timer state
  const pendingTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pendingClusters = useRef(new Map<string, Cluster>());
  const lastClusterCounts = useRef(new Map<string, number>());
  const solvingClusterKeys = useRef(new Set<string>());

  const solvedFPsSnapshot = useMemo(() => {
    const fps = new Set<string>();
    resolvedAnswers.forEach(ra => {
      solvedClusters.current.get(ra.clusterKey)?.fps.forEach(fp => fps.add(fp));
    });
    return fps;
  }, [resolvedAnswers]);

  useEffect(() => {
    getApiKey()
      .then((key) => {
        if (key) { setApiKey(key); setView("canvas"); }
        else setView("setup");
      })
      .catch((e) => { console.error("keychain read failed:", e); setView("setup"); });
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "p" || e.key === "P") setTool("pen");
      if (e.key === "e" || e.key === "E") setTool("eraser");
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleSolveCluster = useCallback(async (cluster: Cluster) => {
    if (!canvasRef.current) return;
    const { bbox } = cluster;
    const clusterKey = `${Math.round(bbox.centerX / 80)}_${Math.round(bbox.centerY / 80)}`;

    if (solvingClusterKeys.current.has(clusterKey)) return;
    // Bail if all cluster strokes are already solved (e.g. erased then re-solved)
    if (!cluster.strokes.some(s => !solvedFPs.current.has(strokeFP(s)))) return;
    // No equation can have fewer than 3 strokes (two operands + operator minimum)
    if (cluster.strokes.length < 3) return;
    // Don't call the API unless there's a solving operator: = sign or column underline bar
    const placement = detectPlacement(cluster);
    if (placement === "after" && !hasEqualSign(cluster)) return;

    solvingClusterKeys.current.add(clusterKey);
    setSolvingCount(c => c + 1);

    try {
      const base64 = canvasRef.current.getBase64();
      const annotated = await annotateCanvas(base64, [bbox]);
      const res = await solveCanvas(apiKey, annotated, 1);

      setTotalCost(prev => prev + res.estimatedCostUsd);

      const eq = res.equations[0];
      if (!eq?.equation) return;

      const expr = eq.equation.replace(/×/g, "*").replace(/÷/g, "/").replace(/·/g, "*").replace(/π/g, "pi");
      let answer: string;
      try {
        const result = evaluate(expr);
        const num = Number(result);
        if (!isFinite(num)) return;
        answer = Number.isInteger(num)
          ? String(num)
          : String(parseFloat(num.toFixed(maxDecimals)));
      } catch {
        return;
      }

      const ra = resolveAnswerPosition(cluster, placement, answer, strokeSize, eq.equation);

      const fps = new Set<string>();
      cluster.strokes.forEach(s => {
        const fp = strokeFP(s);
        fps.add(fp);
        solvedFPs.current.add(fp);
      });

      // Evict any prior answer whose cluster shares strokes with this one
      const sharedKeys = new Set<string>();
      solvedClusters.current.forEach((info, key) => {
        if (key === ra.clusterKey) return;
        if ([...fps].some(fp => info.fps.has(fp))) sharedKeys.add(key);
      });
      sharedKeys.forEach(key => {
        const info = solvedClusters.current.get(key);
        if (info) info.fps.forEach(fp => solvedFPs.current.delete(fp));
        solvedClusters.current.delete(key);
      });

      solvedClusters.current.set(ra.clusterKey, { bbox: ra.clusterBBox, fps });

      setResolvedAnswers(prev => {
        const filtered = sharedKeys.size > 0 ? prev.filter(p => !sharedKeys.has(p.clusterKey)) : prev;
        const exists = filtered.some(p => answersOverlap(p, ra));
        return exists ? filtered : [...filtered, ra];
      });
    } catch (e: unknown) {
      console.error("Solve error:", e instanceof Error ? e.message : e);
    } finally {
      solvingClusterKeys.current.delete(clusterKey);
      setSolvingCount(c => c - 1);
    }
  }, [apiKey, strokeSize]);

  const handleCapture = useCallback(() => {
    const strokes = canvasRef.current?.getStrokes().filter(s => s.mode === "pen") ?? [];
    if (!strokes.length) { console.log("no strokes to capture"); return; }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const s of strokes)
      for (const [x, y] of s.points) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    const w = maxX - minX, h = maxY - minY;
    const normalized = strokes.map(s =>
      s.points.map(([x, y]) => [
        Math.round(((x - minX) / w) * 100) / 100,
        Math.round(((y - minY) / h) * 100) / 100,
      ])
    );
    console.log("STROKES:", JSON.stringify({ strokes: normalized }));
  }, []);

  const handleStrokeEnd = useCallback((stroke: StrokeData) => {
    const erasedFPs = new Set<string>();

    if (stroke.mode === "eraser" && stroke.points.length > 0) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of stroke.points) {
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      const toUnlock: string[] = [];
      solvedClusters.current.forEach((info, key) => {
        const dx = Math.max(0, Math.max(info.bbox.minX, minX) - Math.min(info.bbox.maxX, maxX));
        const dy = Math.max(0, Math.max(info.bbox.minY, minY) - Math.min(info.bbox.maxY, maxY));
        if (dx === 0 && dy === 0) toUnlock.push(key);
      });
      if (toUnlock.length > 0) {
        toUnlock.forEach(key => {
          const info = solvedClusters.current.get(key);
          if (info) { info.fps.forEach(fp => { erasedFPs.add(fp); solvedFPs.current.delete(fp); }); }
          solvedClusters.current.delete(key);
        });
        canvasRef.current?.removeStrokesByFP(erasedFPs);
        setResolvedAnswers(prev => prev.filter(a => !toUnlock.includes(a.clusterKey)));
      }
    }

    if (!canvasRef.current) return;
    // Filter out strokes removed this tick (React state hasn't updated yet)
    const allStrokes = canvasRef.current.getStrokes().filter(s => !erasedFPs.has(strokeFP(s)));
    const unsolvedStrokes = allStrokes.filter(s => !solvedFPs.current.has(strokeFP(s)));
    const rawClusters = clusterStrokes(unsolvedStrokes, allStrokes);

    // Eviction pass: only for pen strokes — eraser strokes are handled above.
    // Runs over ALL raw clusters (including narrow ones that won't be solved) so
    // that drawing a thin stroke like "1" into a solved cluster still clears the answer.
    const allEvictedKeys = new Set<string>();
    if (stroke.mode === "pen") for (const cluster of rawClusters) {
      solvedClusters.current.forEach((info, solvedKey) => {
        if (allEvictedKeys.has(solvedKey)) return;
        const b1 = info.bbox, b2 = cluster.bbox;
        const intW = Math.max(0, Math.min(b1.maxX, b2.maxX) - Math.max(b1.minX, b2.minX));
        const intH = Math.max(0, Math.min(b1.maxY, b2.maxY) - Math.max(b1.minY, b2.minY));
        const intersection = intW * intH;
        const smaller = Math.min((b1.maxX - b1.minX) * (b1.maxY - b1.minY), (b2.maxX - b2.minX) * (b2.maxY - b2.minY));
        const yGap = Math.max(0, Math.max(b1.minY, b2.minY) - Math.min(b1.maxY, b2.maxY));
        const minW = Math.min(b1.maxX - b1.minX, b2.maxX - b2.minX);
        const vertAdj = yGap < 150 && intW > minW * 0.4;
        if ((smaller > 0 && intersection / smaller > 0.05) || vertAdj) {
          info.fps.forEach(fp => solvedFPs.current.delete(fp));
          solvedClusters.current.delete(solvedKey);
          allEvictedKeys.add(solvedKey);
        }
      });
    }
    if (allEvictedKeys.size > 0) {
      setResolvedAnswers(prev => prev.filter(ra => !allEvictedKeys.has(ra.clusterKey)));
    }

    const validClusters = rawClusters.filter(c => {
      const w = c.bbox.maxX - c.bbox.minX;
      const h = c.bbox.maxY - c.bbox.minY;
      return w >= 40 && h >= 40;
    });

    const currentKeys = new Set<string>();
    for (const cluster of validClusters) {
      const key = `${Math.round(cluster.bbox.centerX / 80)}_${Math.round(cluster.bbox.centerY / 80)}`;
      currentKeys.add(key);

      // Don't interfere with in-flight solves
      if (solvingClusterKeys.current.has(key)) continue;

      const prevCount = lastClusterCounts.current.get(key) ?? -1;
      const currCount = cluster.strokes.length;

      if (currCount !== prevCount) {
        lastClusterCounts.current.set(key, currCount);
        pendingClusters.current.set(key, cluster);

        if (pendingTimers.current.has(key)) {
          clearTimeout(pendingTimers.current.get(key)!);
          pendingTimers.current.delete(key);
        }

        const timer = setTimeout(() => {
          pendingTimers.current.delete(key);
          lastClusterCounts.current.delete(key);
          setHasPending(pendingTimers.current.size > 0);
          pendingClusters.current.delete(key);
          if (!canvasRef.current) return;
          // Re-cluster at fire time so eviction-unlocked strokes are included
          const freshStrokes = canvasRef.current.getStrokes();
          const freshUnsolved = freshStrokes.filter(s => !solvedFPs.current.has(strokeFP(s)));
          const freshValid = clusterStrokes(freshUnsolved, freshStrokes).filter(c =>
            (c.bbox.maxX - c.bbox.minX) >= 40 && (c.bbox.maxY - c.bbox.minY) >= 40
          );
          const [kx, ky] = key.split('_').map(Number);
          let best: Cluster | null = null, bestDist = Infinity;
          for (const c of freshValid) {
            const dist = Math.hypot(Math.round(c.bbox.centerX / 80) - kx, Math.round(c.bbox.centerY / 80) - ky);
            if (dist < bestDist) { bestDist = dist; best = c; }
          }
          if (best && bestDist <= 2) handleSolveCluster(best);
        }, 2000);
        pendingTimers.current.set(key, timer);
      }
    }

    // Cancel timers for clusters that disappeared (merged or erased)
    for (const [key, timer] of pendingTimers.current) {
      if (!currentKeys.has(key)) {
        clearTimeout(timer);
        pendingTimers.current.delete(key);
        lastClusterCounts.current.delete(key);
        pendingClusters.current.delete(key);
      }
    }

    setHasPending(pendingTimers.current.size > 0);
  }, [handleSolveCluster]);

  if (view === "loading") {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
        <div style={{ color: "var(--text-muted)", fontSize: "14px" }}>Loading…</div>
      </div>
    );
  }

  if (view === "setup") {
    return (
      <ApiKeySetup onKeySet={(key) => { setApiKey(key); setView("canvas"); }} />
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
      <Toolbar
        tool={tool}
        strokeSize={strokeSize}
        solving={solvingCount > 0}
        autoSolveStatus={hasPending ? "pending" : "idle"}
        showClusters={showClusters}
        totalCostUsd={totalCost}
        onToolChange={setTool}
        onStrokeSizeChange={setStrokeSize}
        onShowClustersChange={setShowClusters}
        onCapture={handleCapture}
        onSettings={() => setShowSettings(true)}
        onClear={() => {
          pendingTimers.current.forEach(timer => clearTimeout(timer));
          pendingTimers.current.clear();
          pendingClusters.current.clear();
          lastClusterCounts.current.clear();
          setHasPending(false);
          canvasRef.current?.clear();
          setResolvedAnswers([]);
          solvedFPs.current.clear();
          solvedClusters.current.clear();
        }}
      />

      <div style={{ flex: 1, overflow: "hidden", background: "#000000", padding: "16px" }}>
        <div style={{ width: "100%", height: "100%", background: "#0b0b0b", borderRadius: "8px", overflow: "hidden", boxShadow: "0 2px 12px rgba(0,0,0,0.3)" }}>
          <Canvas
            ref={canvasRef}
            tool={tool}
            strokeSize={strokeSize}
            resolvedAnswers={resolvedAnswers}
            showClusters={showClusters}
            solvedStrokeFPs={solvedFPsSnapshot}
            onStrokeEnd={handleStrokeEnd}
          />
        </div>
      </div>

      {showSettings && (
        <Settings
          onClose={() => setShowSettings(false)}
          onKeyUpdated={(key) => { setApiKey(key); setShowSettings(false); }}
          onKeyDeleted={() => { setApiKey(""); setShowSettings(false); setView("setup"); }}
          maxDecimals={maxDecimals}
          onMaxDecimalsChange={(v) => { setMaxDecimals(v); localStorage.setItem("naipkin-max-decimals", String(v)); }}
        />
      )}
    </div>
  );
}

