"use client";

// ─── Browser Fingerprint Utility ──────────────────────────────────────────
const FP_KEY = "writwhit_fp_v1";
const FP_UA_KEY = "writwhit_fp_ua";

// ─── SSR guard ────────────────────────────────────────────────────────────
function isBrowser(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof navigator !== "undefined"
  );
}

// ─── SHA-256 helper (Web Crypto API) ─────────────────────────────────────
async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      const chr = input.charCodeAt(i);
      hash = (hash << 5) - hash + chr;
      hash |= 0;
    }
    return Math.abs(hash).toString(16).padStart(64, "0").slice(0, 64);
  }
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const bytes = new Uint8Array(hashBuffer);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// ─── Best-effort signal collectors ────────────────────────────────────────
function collectNavigatorSignals(): string {
  const parts: string[] = [];
  try {
    parts.push(`ua=${navigator.userAgent || ""}`);
  } catch {
    parts.push("ua=");
  }
  try {
    parts.push(`lang=${navigator.language || ""}`);
  } catch {
    parts.push("lang=");
  }
  try {
    parts.push(`platform=${navigator.platform || ""}`);
  } catch {
    parts.push("platform=");
  }
  try {
    parts.push(`vendor=${navigator.vendor || ""}`);
  } catch {
    parts.push("vendor=");
  }
  return parts.join("|");
}

function collectScreenSignals(): string {
  const parts: string[] = [];
  try {
    parts.push(`sw=${screen.width || 0}`);
  } catch {
    parts.push("sw=0");
  }
  try {
    parts.push(`sh=${screen.height || 0}`);
  } catch {
    parts.push("sh=0");
  }
  try {
    parts.push(`scd=${screen.colorDepth || 0}`);
  } catch {
    parts.push("scd=0");
  }
  return parts.join("|");
}

function collectTimezoneSignal(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    return `tz=${tz}`;
  } catch {
    return "tz=";
  }
}

function collectCanvasSignal(): string | null {
  try {
    const canvas = document.createElement("canvas");
    if (!canvas || !canvas.getContext) return null;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    canvas.width = 220;
    canvas.height = 30;
    ctx.textBaseline = "top";
    ctx.font = "14px 'Arial'";
    ctx.fillStyle = "#f60";
    ctx.fillRect(125, 1, 62, 20);
    ctx.fillStyle = "#069";
    ctx.fillText("WritWhit fingerprint 🌐", 2, 15);
    ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
    ctx.fillText("WritWhit fingerprint 🌐", 4, 17);

    const dataUrl = canvas.toDataURL();
    if (!dataUrl || dataUrl === "data:,") return null;
    return `canvas=${dataUrl}`;
  } catch {
    return null;
  }
}

function collectWebGLSignal(): string | null {
  try {
    const canvas = document.createElement("canvas");
    if (!canvas || !canvas.getContext) return null;
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return null;

    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return null;

    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    if (!renderer) return null;
    return `gl=${renderer}`;
  } catch {
    return null;
  }
}

// ─── Fingerprint generation ───────────────────────────────────────────────

/** Generates a SHA-256 fingerprint from browser signals. */
export async function generateFingerprint(): Promise<string> {
  if (!isBrowser()) {
    return "0".repeat(64);
  }

  const signals: string[] = [];

  signals.push(collectNavigatorSignals());
  signals.push(collectScreenSignals());
  signals.push(collectTimezoneSignal());

  const canvas = collectCanvasSignal();
  if (canvas) signals.push(canvas);

  const webgl = collectWebGLSignal();
  if (webgl) signals.push(webgl);

  const combined = signals.join("||");
  return sha256Hex(combined);
}

// ─── Cached fingerprint (localStorage) ────────────────────────────────────
let fingerprintPromise: Promise<string> | null = null;

/** Returns a cached fingerprint, or generates + caches a new one. */
export async function getFingerprint(): Promise<string> {
  if (!isBrowser()) {
    return "0".repeat(64);
  }
  if (fingerprintPromise) {
    return fingerprintPromise;
  }

  fingerprintPromise = (async () => {
    try {
      const cachedFp = localStorage.getItem(FP_KEY);
      const cachedUa = localStorage.getItem(FP_UA_KEY);
      const currentUa = navigator.userAgent;

      if (cachedFp && cachedUa === currentUa) {
        return cachedFp;
      }
      const fp = await generateFingerprint();
      try {
        localStorage.setItem(FP_KEY, fp);
        localStorage.setItem(FP_UA_KEY, currentUa);
      } catch {
      }
      return fp;
    } catch {
      try {
        const fallback = await generateFingerprint();
        return fallback;
      } catch {
        return "0".repeat(64);
      }
    } finally {
      fingerprintPromise = null;
    }
  })();

  return fingerprintPromise;
}

/** Pre-computes the fingerprint on app load. */
export function precomputeFingerprint(): void {
  if (!isBrowser()) return;
  getFingerprint().catch(() => {});
}
