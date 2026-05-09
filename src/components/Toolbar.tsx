import { useEffect, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import NapkinIcon from "./NapkinIcon";


interface Props {
  tool: "pen" | "eraser";
  strokeSize: number;
  solving: boolean;
  autoSolveStatus: "idle" | "pending";
  showClusters: boolean;
  totalCostUsd: number;
  onToolChange: (t: "pen" | "eraser") => void;
  onStrokeSizeChange: (s: number) => void;
  onClear: () => void;
  onShowClustersChange: (v: boolean) => void;
  onSettings: () => void;
  onCapture?: () => void;
}

export default function Toolbar({
  tool,
  strokeSize,
  solving,
  autoSolveStatus,
  showClusters,
  totalCostUsd,
  onToolChange,
  onStrokeSizeChange,
  onClear,
  onShowClustersChange,
  onSettings,
  onCapture,
}: Props) {
  const [showDebug, setShowDebug] = useState(false);
  const fmtCost = (n: number) => n < 0.001 ? "$0.000" : `$${n.toFixed(3)}`;
  const sizeWheelRef = useRef<HTMLDivElement>(null);
  const strokeSizeRef = useRef(strokeSize);
  useEffect(() => { strokeSizeRef.current = strokeSize; }, [strokeSize]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setShowDebug(v => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    const handler = () => {};
    window.addEventListener("wheel", handler);
    return () => window.removeEventListener("wheel", handler);
  }, []);
  useEffect(() => {
    const handler = (e: WheelEvent) => {
      const next = Math.min(30, Math.max(2, strokeSizeRef.current - Math.sign(e.deltaY)));
      onStrokeSizeChange(next);
    };
    window.addEventListener("wheel", handler);
    return () => window.removeEventListener("wheel", handler);
  }, [onStrokeSizeChange]);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!(e.target as HTMLElement).closest("button, input, label, a")) {
      getCurrentWindow().startDragging();
    }
  };

  return (
    <div
      onMouseDown={handleMouseDown}
      style={{
        display: "flex",
        alignItems: "center",
        gap: "8px",
        padding: "10px 16px",
        background: "#0b0b0b",
        borderBottom: "1px solid var(--border)",
        flexShrink: 0,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "6px", marginRight: "4px" }}>
        <NapkinIcon size={28} />
        <span style={{ fontSize: "18px", fontWeight: 700, letterSpacing: "-0.3px", color: "var(--text)", userSelect: "none" }}>
          n<span style={{ color: "var(--accent)" }}>ai</span>pkin
        </span>
      </div>

      <Divider />

      <ToolBtn active={tool === "pen"} onClick={() => onToolChange("pen")} title="Pen (P)">
        <PenIcon />
      </ToolBtn>
      <ToolBtn active={tool === "eraser"} onClick={() => onToolChange("eraser")} title="Eraser (E)">
        <EraserIcon />
      </ToolBtn>

      <Divider />

      <div
        ref={sizeWheelRef}
        title={`Stroke size: ${strokeSize} (scroll to change)`}
        style={{ width: "34px", height: "34px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "default", flexShrink: 0 }}
      >
        <div style={{
          width: `${Math.max(3, Math.round(strokeSize * 0.75))}px`,
          height: `${Math.max(3, Math.round(strokeSize * 0.75))}px`,
          maxWidth: "24px",
          maxHeight: "24px",
          borderRadius: "50%",
          background: "var(--accent)",
          transition: "width 0.1s, height 0.1s",
        }} />
      </div>

      <Divider />

      <ToolBtn active={false} onClick={onClear} title="Clear canvas">
        <TrashIcon />
      </ToolBtn>

      <div style={{ flex: 1 }} />

      <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--accent)", fontSize: "12px" }}>
        {solving && <><Spinner /><span>Solving…</span></>}
        {!solving && autoSolveStatus === "pending" && <><PulsingDot /><span>Analyzing…</span></>}
      </div>

      {showDebug && (
        <>
          <Divider />
          <label style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "12px", color: "var(--accent)", cursor: "pointer", userSelect: "none" }}>
            <input
              type="checkbox"
              checked={showClusters}
              onChange={(e) => onShowClustersChange(e.target.checked)}
              style={{ accentColor: "var(--accent)", cursor: "pointer" }}
            />
            Clusters
          </label>
          {onCapture && (
            <ToolBtn active={false} onClick={onCapture} title="Capture strokes to console">
              <CaptureIcon />
            </ToolBtn>
          )}
        </>
      )}

      <Divider />

      <span style={{ fontSize: "16px", color: "var(--accent)" }}>{fmtCost(totalCostUsd)} est. cost</span>

      <button
        onClick={onSettings}
        title="Settings"
        style={{ width: "32px", height: "32px", borderRadius: "8px", border: "none", background: "transparent", color: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      >
        <GearIcon />
      </button>

      <Divider />

      <button
        onClick={() => getCurrentWindow().minimize()}
        title="Minimize"
        style={{ width: "28px", height: "28px", borderRadius: "6px", border: "none", background: "transparent", color: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "16px", lineHeight: 1 }}
      >
        ─
      </button>
      <button
        onClick={() => getCurrentWindow().close()}
        title="Close"
        style={{ width: "28px", height: "28px", borderRadius: "6px", border: "none", background: "transparent", color: "var(--accent)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", fontSize: "16px", lineHeight: 1 }}
      >
        ✕
      </button>

    </div>
  );
}

function ToolBtn({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      style={{
        width: "34px",
        height: "34px",
        borderRadius: "8px",
        border: "none",
        background: active ? "var(--surface-2)" : "transparent",
        color: active ? "var(--accent)" : "var(--accent)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        transition: "background 0.1s, color 0.1s",
      }}
    >
      {children}
    </button>
  );
}

function Divider() {
  return (
    <div
      style={{ width: "1px", height: "22px", background: "var(--border)", margin: "0 4px" }}
    />
  );
}

function PenIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
    </svg>
  );
}

function EraserIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 20H7L3 16l11-11 7 7-1 8z" />
      <path d="M6.0001 11.0001L13 18" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
      <path d="M9 6V4h6v2" />
    </svg>
  );
}


function PulsingDot() {
  return (
    <div
      style={{
        width: "7px",
        height: "7px",
        borderRadius: "50%",
        background: "var(--accent)",
        animation: "pulse 1.2s ease-in-out infinite",
      }}
    >
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }`}</style>
    </div>
  );
}

function CaptureIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2L2 7l10 5 10-5-10-5z" />
      <path d="M2 17l10 5 10-5" />
      <path d="M2 12l10 5 10-5" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      style={{ animation: "spin 0.8s linear infinite" }}
    >
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
    </svg>
  );
}
