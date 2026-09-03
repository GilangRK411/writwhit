const BACKEND_PORT = "8080";
const isDev = process.env.NODE_ENV === "development";

/**
 * Build API URL.
 * Dev: /api/<path> → Next.js proxy → backend
 * Prod: /<path>?XTransformPort=8080 → Caddy gateway
 */
export function buildApiUrl(
  path: string,
  extraQuery?: Record<string, string | number | undefined>
): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;

  // Prevent callers from passing /api/ twice.
  const trimmed = normalized.startsWith("/api/")
    ? normalized.slice("/api".length)
    : normalized;

  const params = new URLSearchParams();

  if (!isDev) {
    params.set("XTransformPort", BACKEND_PORT);
  }

  if (extraQuery) {
    for (const [key, value] of Object.entries(extraQuery)) {
      if (value !== undefined && value !== null) {
        params.set(key, String(value));
      }
    }
  }

  const query = params.toString();
  const pathWithQuery = query ? `${trimmed}?${query}` : trimmed;

  return isDev ? `/api${pathWithQuery}` : pathWithQuery;
}

export const API_MODE = isDev ? "dev" : "prod";
export const API_BASE_URL = isDev
  ? "/api (proxied to :8080)"
  : "(relative, via gateway)";