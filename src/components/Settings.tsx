import { useState } from "react";
import { validateApiKey } from "../lib/claude";
import { setApiKey, deleteApiKey } from "../lib/keychain";

interface Props {
  onClose: () => void;
  onKeyUpdated: (key: string) => void;
  onKeyDeleted: () => void;
  maxDecimals: number;
  onMaxDecimalsChange: (v: number) => void;
}

export default function Settings({ onClose, onKeyUpdated, onKeyDeleted, maxDecimals, onMaxDecimalsChange }: Props) {
  const [key, setKey] = useState("");
  const [status, setStatus] = useState<"idle" | "validating" | "deleting" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleUpdate = async () => {
    if (!key.trim()) return;
    setStatus("validating");
    setErrorMsg("");
    try {
      await validateApiKey(key.trim());
      await setApiKey(key.trim());
      onKeyUpdated(key.trim());
      onClose();
    } catch (e: unknown) {
      setStatus("error");
      const msg = e instanceof Error ? e.message : String(e);
      setErrorMsg(msg.includes("401") ? "Invalid API key." : msg);
    }
  };

  const handleDelete = async () => {
    setStatus("deleting");
    await deleteApiKey();
    onKeyDeleted();
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 100,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: "420px",
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "16px",
          padding: "28px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 600 }}>Settings</h2>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: "var(--text-muted)",
              fontSize: "20px",
              lineHeight: 1,
              padding: "4px",
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <label style={{ fontSize: "13px", fontWeight: 500 }}>Decimal places</label>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <button
              onClick={() => onMaxDecimalsChange(Math.max(0, maxDecimals - 1))}
              style={{ width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--text)", fontSize: "16px", cursor: "pointer" }}
            >−</button>
            <span style={{ fontSize: "14px", fontWeight: 600, minWidth: "16px", textAlign: "center" }}>{maxDecimals}</span>
            <button
              onClick={() => onMaxDecimalsChange(Math.min(10, maxDecimals + 1))}
              style={{ width: "28px", height: "28px", borderRadius: "6px", border: "1px solid var(--border)", background: "var(--surface-2)", color: "var(--text)", fontSize: "16px", cursor: "pointer" }}
            >+</button>
          </div>
        </div>

        <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "4px 0" }} />

        <div>
          <label style={{ display: "block", fontSize: "13px", color: "var(--text-muted)", marginBottom: "8px", fontWeight: 500 }}>
            Update API Key
          </label>
          <input
            type="password"
            placeholder="sk-ant-api03-…"
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setStatus("idle");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleUpdate()}
            style={{
              width: "100%",
              padding: "10px 12px",
              borderRadius: "8px",
              border: `1px solid ${status === "error" ? "var(--danger)" : "var(--border)"}`,
              background: "var(--surface-2)",
              color: "var(--text)",
              fontSize: "14px",
              outline: "none",
            }}
          />
          {status === "error" && (
            <p style={{ margin: "6px 0 0", fontSize: "12px", color: "var(--danger)" }}>
              {errorMsg}
            </p>
          )}
        </div>

        <button
          onClick={handleUpdate}
          disabled={status === "validating" || !key.trim()}
          style={{
            padding: "10px",
            borderRadius: "8px",
            border: "none",
            background: status === "validating" || !key.trim() ? "var(--surface-2)" : "var(--accent)",
            color: status === "validating" || !key.trim() ? "var(--text-muted)" : "#0d0d10",
            fontWeight: 600,
            fontSize: "14px",
            cursor: status === "validating" || !key.trim() ? "not-allowed" : "pointer",
          }}
        >
          {status === "validating" ? "Validating…" : "Update Key"}
        </button>

        <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "4px 0" }} />

        <button
          onClick={handleDelete}
          disabled={status === "deleting"}
          style={{
            padding: "10px",
            borderRadius: "8px",
            border: "1px solid var(--danger)",
            background: "transparent",
            color: "var(--danger)",
            fontWeight: 500,
            fontSize: "14px",
            cursor: "pointer",
          }}
        >
          {status === "deleting" ? "Removing…" : "Remove API Key"}
        </button>
      </div>
    </div>
  );
}
