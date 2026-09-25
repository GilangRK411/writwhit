"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Check, Search, Trash2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";
import {
  getUserPreferences,
  updateUserPreferences,
  deleteUserPreferences,
  getContentPreferences,
  updateContentPreferences,
  QK_USER_PREFERENCES,
  QK_CONTENT_PREFERENCES,
  type PreferenceItem,
} from "@/lib/api/users";
import { listCategories } from "@/lib/api/categories";
import { listTags } from "@/lib/api/tags";
import { ApiError, type UserResponse } from "@/types/api";
import { cn } from "@/lib/utils";

// ─── ContentPreferencesSection ────────────────────────────────────────────
export function ContentPreferencesSection({
  user,
}: {
  user?: UserResponse | null;
}) {
  return (
    <div className="flex flex-col gap-6">
      <TagCategoryPreferences />
      <AdultContentToggle user={user} />
    </div>
  );
}

// ─── Tag & Category Preferences ────────────────────────────────────────────

function computeIsAdult(birthDate?: string | null): boolean {
  if (!birthDate) return false;
  const birth = new Date(birthDate);
  if (isNaN(birth.getTime())) return false;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const mDiff = now.getMonth() - birth.getMonth();
  if (mDiff < 0 || (mDiff === 0 && now.getDate() < birth.getDate())) age--;
  return age >= 18;
}

function TagCategoryPreferences() {
  const queryClient = useQueryClient();

  // ── Fetch current preferences ──
  const prefsQuery = useQuery({
    queryKey: QK_USER_PREFERENCES,
    queryFn: getUserPreferences,
    staleTime: 0,
    retry: 1,
    throwOnError: false,
  });

  // ── Fetch all available categories + tags ──
  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
    staleTime: 300_000,
    retry: 1,
    throwOnError: false,
  });

  const tagsQuery = useQuery({
    queryKey: ["tags", "all"],
    queryFn: () => listTags("use_count", 200),
    staleTime: 300_000,
    retry: 1,
    throwOnError: false,
  });

  // ── Local state: selected slugs ──
  const [selectedTags, setSelectedTags] = useState<Set<string>>(new Set());
  const [selectedCategories, setSelectedCategories] = useState<Set<string>>(
    new Set()
  );
  const [initialized, setInitialized] = useState(false);
  const [tagSearch, setTagSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Initialize from fetched preferences (once)
  useEffect(() => {
    if (prefsQuery.data && !initialized) {
      setSelectedTags(
        new Set(prefsQuery.data.tags.map((t) => t.slug))
      );
      setSelectedCategories(
        new Set(prefsQuery.data.categories.map((c) => c.slug))
      );
      setInitialized(true);
    }
  }, [prefsQuery.data, initialized]);

  // ── Dirty check ──
  const originalTags = useMemo(
    () => new Set(prefsQuery.data?.tags.map((t) => t.slug) ?? []),
    [prefsQuery.data]
  );
  const originalCategories = useMemo(
    () => new Set(prefsQuery.data?.categories.map((c) => c.slug) ?? []),
    [prefsQuery.data]
  );

  const tagsChanged =
    selectedTags.size !== originalTags.size ||
    [...selectedTags].some((s) => !originalTags.has(s));
  const catsChanged =
    selectedCategories.size !== originalCategories.size ||
    [...selectedCategories].some((s) => !originalCategories.has(s));
  const hasChanges = tagsChanged || catsChanged;

  // ── Handlers ──
  // Max limits: 3 categories, 5 tags. When the limit is reached, selecting
  // a new item is blocked (deselecting existing items is always allowed).
  const MAX_CATEGORIES = 3;
  const MAX_TAGS = 5;

  function toggleTag(slug: string) {
    setSelectedTags((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        if (next.size >= MAX_TAGS) {
          toast.error(`You can select up to ${MAX_TAGS} tags.`);
          return prev;
        }
        next.add(slug);
      }
      return next;
    });
  }

  function toggleCategory(slug: string) {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) {
        next.delete(slug);
      } else {
        if (next.size >= MAX_CATEGORIES) {
          toast.error(`You can select up to ${MAX_CATEGORIES} categories.`);
          return prev;
        }
        next.add(slug);
      }
      return next;
    });
  }

  function handleReset() {
    setSelectedTags(new Set(originalTags));
    setSelectedCategories(new Set(originalCategories));
  }

  async function handleSave() {
    if (!hasChanges || saving) return;
    setSaving(true);
    try {
      const fresh = await updateUserPreferences({
        tags: [...selectedTags],
        categories: [...selectedCategories],
      });
      queryClient.setQueryData(QK_USER_PREFERENCES, fresh);
      setSelectedTags(new Set(fresh.tags.map((t) => t.slug)));
      setSelectedCategories(new Set(fresh.categories.map((c) => c.slug)));
      toast.success("Preferences saved");
    } catch (err) {
      const msg = err instanceof ApiError
        ? err.code === 0 ? "Server not reachable." : err.message
        : err instanceof Error
        ? err.message
        : "Failed to save preferences.";
      console.error("[content-preferences] save error:", err);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAll() {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteUserPreferences();
      queryClient.setQueryData(QK_USER_PREFERENCES, { tags: [], categories: [] });
      setSelectedTags(new Set());
      setSelectedCategories(new Set());
      toast.success("All preferences removed");
    } catch (err) {
      const msg = err instanceof ApiError
        ? err.code === 0 ? "Server not reachable." : err.message
        : err instanceof Error
        ? err.message
        : "Failed to delete preferences.";
      console.error("[content-preferences] delete error:", err);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  }

  // ── Filtered tags for display ──
  const allTags = tagsQuery.data ?? [];
  const filteredTags = useMemo(() => {
    const q = tagSearch.toLowerCase().trim();
    if (!q) return allTags;
    return allTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [allTags, tagSearch]);

  const allCategories = categoriesQuery.data ?? [];

  // ── Loading state ──
  if (prefsQuery.isLoading || categoriesQuery.isLoading || tagsQuery.isLoading) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <SectionHeader title="Tag & Category Preferences" subtitle="Personalize your feed by selecting topics you enjoy." />
        <div className="p-6 flex flex-col gap-4">
          <Skeleton className="h-5 w-24" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-24 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-5 w-16" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-7 w-20 rounded-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Error state ──
  if (prefsQuery.isError) {
    return (
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <SectionHeader title="Tag & Category Preferences" />
        <div className="p-6 text-center">
          <p className="text-sm text-zinc-500">Failed to load preferences.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => prefsQuery.refetch()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <SectionHeader
        title="Tag & Category Preferences"
        subtitle="Personalize your feed by selecting topics you enjoy."
      />

      <div className="p-6 flex flex-col gap-6">
        {/* ── Categories ── */}
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
            Categories
          </h4>
          {allCategories.length === 0 ? (
            <p className="text-xs text-zinc-400">No categories available.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {allCategories.map((cat) => {
                const slug = cat.slug ?? cat.id;
                const selected = selectedCategories.has(slug);
                return (
                  <PreferencePill
                    key={cat.id}
                    label={cat.name}
                    selected={selected}
                    onClick={() => toggleCategory(slug)}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* ── Tags ── */}
        <div className="flex flex-col gap-2">
          <h4 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
            Tags
          </h4>

          {/* Search input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <Input
              type="text"
              value={tagSearch}
              onChange={(e) => setTagSearch(e.target.value)}
              placeholder="Search tags..."
              className="pl-9 h-9"
            />
          </div>

          {filteredTags.length === 0 ? (
            <p className="text-xs text-zinc-400">
              {tagSearch ? "No tags match your search." : "No tags available."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto">
              {filteredTags.map((tag) => {
                const slug = tag.slug ?? tag.id;
                const selected = selectedTags.has(slug);
                return (
                  <PreferencePill
                    key={tag.id}
                    label={tag.name}
                    selected={selected}
                    onClick={() => toggleTag(slug)}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* ── Footer: dirty count + Reset + Save + Delete ── */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {selectedCategories.size}/{MAX_CATEGORIES} categories + {selectedTags.size}/{MAX_TAGS} tags selected
              {hasChanges && " (unsaved)"}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              disabled={!hasChanges || saving || deleting}
              className="text-xs h-7"
            >
              Reset
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDeleteAll}
              disabled={deleting || (selectedTags.size === 0 && selectedCategories.size === 0)}
              className="text-xs h-7 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-900/50 hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              {deleting ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Trash2 className="h-3 w-3" />
              )}
              Delete All
            </Button>
          </div>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!hasChanges || saving || deleting}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── PreferencePill ─────────────────────────────────────────────────────────

function PreferencePill({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
        selected
          ? "bg-orange-500 text-white border-orange-500 hover:bg-orange-600"
          : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-orange-300 dark:hover:border-orange-700"
      )}
    >
      {label}
      {selected && <Check className="h-3 w-3" />}
    </button>
  );
}

// ─── Adult Content Toggle ──────────────────────────────────────────────────

function AdultContentToggle({ user }: { user?: UserResponse | null }) {
  const queryClient = useQueryClient();
  const [localEnabled, setLocalEnabled] = useState(false);
  const [patching, setPatching] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: QK_CONTENT_PREFERENCES,
    queryFn: getContentPreferences,
    staleTime: 0,
    retry: 1,
    throwOnError: false,
  });

  // Sync local state with fetched data
  useEffect(() => {
    if (data) setLocalEnabled(data.adult_content_enabled);
  }, [data]);

  // Two-layer age check: server-side (is_adult from API) + client-side
  // (compute from birth_date as fallback for initial render before API
  // responds).
  const clientIsAdult = computeIsAdult(user?.birth_date);
  const isAdult = data?.is_adult ?? clientIsAdult;
  const canEnable = data?.can_enable ?? clientIsAdult;

  async function handleToggle(checked: boolean) {
    if (patching) return;
    // Optimistic update
    setLocalEnabled(checked);
    setPatching(true);
    try {
      const fresh = await updateContentPreferences({
        adult_content_enabled: checked,
      });
      queryClient.setQueryData(QK_CONTENT_PREFERENCES, fresh);
      setLocalEnabled(fresh.adult_content_enabled);
      toast.success(
        checked
          ? "Adult content enabled"
          : "Adult content disabled"
      );
    } catch (err) {
      // Revert on error
      setLocalEnabled(!checked);
      if (err instanceof ApiError && err.code === 403) {
        toast.error("You must be 18+ to enable adult content.");
      } else {
        const msg = err instanceof ApiError
          ? err.code === 0 ? "Server not reachable." : err.message
          : "Failed to update adult content setting.";
        toast.error(msg);
      }
    } finally {
      setPatching(false);
    }
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <SectionHeader title="Adult Content" subtitle="Control whether adult/mature content appears in your feed and search results." />

      <div className="px-6 py-5">
        {isLoading ? (
          <div className="flex items-center justify-between">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-6 w-11 rounded-full" />
          </div>
        ) : isError ? (
          <p className="text-sm text-zinc-500">Failed to load content preferences.</p>
        ) : (
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex flex-col gap-1">
              <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                Adult Content
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Allow adult/mature content to appear in your feed and search results.
              </p>
              {!isAdult && (
                <p className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1 mt-1">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  You must be 18+ to enable adult content.
                </p>
              )}
              {isAdult && !canEnable && localEnabled && (
                <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">
                  Adult content is currently enabled.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2.5 shrink-0 self-center">
              {patching && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
              )}
              <Switch
                checked={localEnabled}
                onCheckedChange={handleToggle}
                disabled={!canEnable && !localEnabled}
                aria-label="Toggle adult content"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Shared: SectionHeader ─────────────────────────────────────────────────

function SectionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/30">
      <h2 className="text-[11px] font-semibold tracking-wider uppercase text-zinc-500 dark:text-zinc-400">
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5">
          {subtitle}
        </p>
      )}
    </div>
  );
}