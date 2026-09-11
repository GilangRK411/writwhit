"use client";

import { apiGet } from "@/lib/api/client";
import type { CategoryDetail } from "@/types/api";

// ── Query keys ──────────────────────────────────────────────────────────
export const QK_CATEGORIES = ["categories"] as const;

/** GET /categories. */
export async function listCategories(): Promise<CategoryDetail[]> {
  const data = await apiGet<CategoryDetail[] | { items: CategoryDetail[] } | null>(
    "/categories"
  );
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.items)) return data.items;
  return [];
}

export function filterCategories(
  categories: CategoryDetail[],
  query: string,
  limit = 10
): CategoryDetail[] {
  const q = query.toLowerCase().trim();
  if (!q) return categories.slice(0, limit);
  return categories
    .filter((c) => c.name.toLowerCase().includes(q))
    .slice(0, limit);
}
