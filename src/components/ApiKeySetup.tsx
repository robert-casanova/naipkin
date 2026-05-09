import { useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { validateApiKey } from "../lib/claude";
import { setApiKey } from "../lib/keychain";
import NapkinIcon from "./NapkinIcon";

interface Props {
  onKeySet: (key: string) => void;
}

export default function ApiKeySetup({ onKeySet }: Props) {
  const [key, setKey] = useState("");
  const [status, setStatus] = useState<"idle" | "validating" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const handleSubmit = async () => {
    if (!key.trim().startsWith("sk-ant-")) {
      setStatus("error");
      setErrorMsg("Key should start with sk-ant-");
      return;
    }
    setStatus("validating");
    setErrorMsg("");
    try {
      await validateApiKey(key.trim());
      await setApiKey(key.trim());
      onKeySet(key.trim());
    } catch (e: unknown) {
      setStatus("error");
      const msg = e instanceof Error ? e.message : String(e);
      setErrorMsg(msg.includes("401") ? "Invalid API key — check and try again." : msg);
    }
  };

  const win = getCurrentWindow();

  return (
    <div
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest("button, input, label, a")) {
          win.startDragging();
        }
      }}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        gap: "32px",
        padding: "48px",
        position: "relative",
      }}
    >
      <button
        onClick={() => win.close()}
        title="Close"
        style={{ position: "absolute", top: "12px", right: "16px", width: "28px", height: "28px", borderRadius: "6px", border: "none", background: "transparent", color: "var(--accent)", fontSize: "16px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      >
        ✕
      </button>
      <div style={{ textAlign: "center" }}>
        <div style={{ marginBottom: "12px" }}><NapkinIcon size={58} /></div>
        <h1
          style={{
            margin: 0,
            fontSize: "28px",
            fontWeight: 700,
            color: "var(--text)",
            letterSpacing: "-0.02em",
          }}
        >
          n<span style={{ color: "var(--accent)" }}>ai</span>pkin
        </h1>
      </div>

      <div
        style={{
          width: "100%",
          maxWidth: "420px",
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderRadius: "16px",
          padding: "28px",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <div>
          <label
            style={{ display: "block", fontSize: "13px", color: "var(--text-muted)", marginBottom: "8px", fontWeight: 500 }}
          >
            Anthropic API Key
          </label>
          <input
            type="password"
            placeholder="sk-ant-api03-…"
            value={key}
            onChange={(e) => {
              setKey(e.target.value);
              setStatus("idle");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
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
          onClick={handleSubmit}
          disabled={status === "validating" || !key.trim()}
          style={{
            padding: "11px",
            borderRadius: "8px",
            border: "none",
            background: status === "validating" || !key.trim() ? "var(--surface-2)" : "var(--accent)",
            color: status === "validating" || !key.trim() ? "var(--text-muted)" : "#0d0d10",
            fontWeight: 600,
            fontSize: "14px",
            cursor: status === "validating" || !key.trim() ? "not-allowed" : "pointer",
            transition: "background 0.15s",
          }}
        >
          {status === "validating" ? "Validating…" : "Save & Continue"}
        </button>

        <p style={{ margin: 0, fontSize: "12px", color: "var(--text-muted)", textAlign: "center" }}>
          Keys are stored in the OS keychain — never in plain text.{" "}
          <a
            href="https://console.anthropic.com/settings/keys"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--accent)", textDecoration: "none", whiteSpace: "nowrap" }}
          >
            Get a key →
          </a>
        </p>
      </div>
    </div>
  );
}
