"use client";

import { apiGet } from "@/lib/api/client";
import type { TagSummary } from "@/types/api";

/**
 * GET /tags?sort=use_count&limit=5 → TagSummary[] (wrapped in {items: [...]}).
 * Public endpoint — returns all tags sorted by use count (most popular first).
 * Pass `limit` to cap the number of results.
 *
 * The backend returns tags wrapped in {items: [...]} — we normalize to a
 * bare array here.
 */
export async function listTags(
  sort = "use_count",
  limit = 5
): Promise<TagSummary[]> {
  const data = await apiGet<TagSummary[] | { items: TagSummary[] } | null>(
    "/tags",
    { query: { sort, limit } }
  );
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

/**
 * GET /tags?q=<query>&limit=5 → TagSummary[] (wrapped in {items: [...]}).
 * Search tags by name. Returns up to `limit` results.
 *
 * The backend's /tags endpoint doesn't have a `q` query param — it returns
 * ALL tags sorted by use_count. We filter client-side by name to implement
 * search. If the backend adds a `q` param later, we can switch to server-side.
 */
export async function searchTags(
  query: string,
  limit = 5
): Promise<TagSummary[]> {
  // Fetch all tags (limited to a reasonable number for client-side filtering).
  const allTags = await listTags("use_count", 100);
  const q = query.toLowerCase().trim();
  if (!q) return allTags.slice(0, limit);
  return allTags
    .filter((t) => t.name.toLowerCase().includes(q))
    .slice(0, limit);
}
