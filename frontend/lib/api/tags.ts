"use client";

import { apiGet } from "@/lib/api/client";
import type { TagSummary } from "@/types/api";

/**
 * GET /tags?sort=use_count&limit=5 → TagSummary[] (wrapped in {items: [...]}).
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
 */
export async function searchTags(
  query: string,
  limit = 5
): Promise<TagSummary[]> {
  const allTags = await listTags("use_count", 100);
  const q = query.toLowerCase().trim();
  if (!q) return allTags.slice(0, limit);
  return allTags
    .filter((t) => t.name.toLowerCase().includes(q))
    .slice(0, limit);
}
