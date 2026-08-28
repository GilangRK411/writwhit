"use client";

import { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Search, Plus, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { searchTags } from "@/lib/api/tags";

interface TagEditorProps {
  /** Current selected tags (array of tag names). */
  tags: string[];
  /** Called when tags change (add/remove). */
  onTagsChange: (tags: string[]) => void;
  disabled?: boolean;
}

/**
 * Tag editor component for the book edit mode.
 *
 * Features:
 * - Search existing tags via GET /tags (client-side filter by name)
 * - Select a tag from search results (if not already selected)
 * - Create a new tag by pressing Enter (if search returns no match)
 * - Remove a tag by clicking its X badge
 * - All changes are buffered in parent state, saved on Confirm via PATCH /books/:id
 */
export function TagEditor({ tags, onTagsChange, disabled }: TagEditorProps) {
  const [query, setQuery] = useState("");
  const [showResults, setShowResults] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Search tags — debounced via TanStack Query staleTime.
  const { data: searchResults, isLoading: searching } = useQuery({
    queryKey: ["tag-search", query],
    queryFn: () => searchTags(query, 5),
    enabled: query.trim().length > 0,
    staleTime: 30 * 1000, // 30s cache per query
    retry: 1,
    throwOnError: false,
  });

  // Close dropdown on outside click.
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function addTag(name: string) {
    const trimmed = name.trim();
    if (!trimmed || disabled) return;
    // Check for duplicates case-insensitively, but preserve the original case.
    const exists = tags.some((t) => t.toLowerCase() === trimmed.toLowerCase());
    if (exists) return;
    onTagsChange([...tags, trimmed]);
    setQuery("");
    setShowResults(false);
    inputRef.current?.focus();
  }

  function removeTag(name: string) {
    if (disabled) return;
    onTagsChange(tags.filter((t) => t !== name));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      const trimmed = query.trim();
      if (!trimmed) return;
      // If exact match in results, select it.
      const exactMatch = searchResults?.find(
        (t) => t.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (exactMatch) {
        addTag(exactMatch.name);
      } else {
        // Create new tag.
        addTag(trimmed);
      }
    } else if (e.key === "Backspace" && query === "" && tags.length > 0) {
      // Remove last tag on backspace.
      removeTag(tags[tags.length - 1]);
    }
  }

  const results = (searchResults ?? []).filter(
    (t) => !tags.some((selected) => selected.toLowerCase() === t.name.toLowerCase())
  );
  const exactMatchExists = searchResults?.some(
    (t) => t.name.toLowerCase() === query.trim().toLowerCase()
  );

  return (
    <div ref={containerRef} className="relative flex flex-col gap-2">
      <label className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
        Tags
      </label>

      {/* Selected tags */}
      <div className="flex flex-wrap gap-1.5 min-h-[2rem]">
        {tags.map((tag) => (
          <Badge
            key={tag}
            variant="secondary"
            className="bg-orange-50 dark:bg-orange-500/10 text-orange-700 dark:text-orange-400 font-normal gap-1 pr-1"
          >
            {tag}
            {!disabled && (
              <button
                type="button"
                onClick={() => removeTag(tag)}
                className="ml-0.5 rounded-full hover:bg-orange-200 dark:hover:bg-orange-500/20 p-0.5 transition-colors"
                aria-label={`Remove tag ${tag}`}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </Badge>
        ))}
      </div>

      {/* Search input */}
      {!disabled && (
        <div className="relative">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
            <Input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setShowResults(true);
              }}
              onKeyDown={handleKeyDown}
              onFocus={() => setShowResults(true)}
              disabled={disabled}
              placeholder="Search or create a tag..."
              className="pl-9 text-sm"
            />
            {searching && (
              <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 animate-spin" />
            )}
          </div>

          {/* Search results dropdown */}
          {showResults && query.trim().length > 0 && (
            <div className="absolute z-50 mt-1 w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-lg overflow-hidden">
              {results.length > 0 && (
                <div className="flex flex-col">
                  {results.map((tag) => (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => addTag(tag.name)}
                      className="flex items-center justify-between px-3 py-2 text-sm text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors text-left"
                    >
                      <span>{tag.name}</span>
                      {tag.book_count !== undefined && (
                        <span className="text-xs text-zinc-400">
                          {tag.book_count} books
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {/* Create new tag option — show if no exact match */}
              {query.trim().length > 0 && !exactMatchExists && (
                <button
                  type="button"
                  onClick={() => addTag(query.trim())}
                  className="flex items-center gap-2 px-3 py-2 text-sm text-orange-600 dark:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-500/10 transition-colors text-left border-t border-zinc-100 dark:border-zinc-800 w-full"
                >
                  <Plus className="h-4 w-4" />
                  Create <span className="font-medium">&ldquo;{query.trim()}&rdquo;</span>
                </button>
              )}

              {/* No results + no create option (exact match already selected) */}
              {results.length === 0 && exactMatchExists && (
                <div className="px-3 py-2 text-sm text-zinc-400">
                  Tag already selected
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Helper text */}
      {!disabled && (
        <p className="text-xs text-zinc-400 dark:text-zinc-500">
          Press Enter to add a tag. New tags will be created automatically.
        </p>
      )}
    </div>
  );
}