"use client";

import { useState, useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  AlertCircle,
  Shield,
  User as UserIcon,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getMyPrivacy,
  updateMyPrivacy,
  DEFAULT_PRIVACY,
  QK_USER_PRIVACY,
  type PrivacySettings,
  type PrivacyFieldKey,
} from "@/lib/api/users";
import { ApiError } from "@/types/api";
import { cn } from "@/lib/utils";

// ─── Field configuration (grouped for the UI) ─────────────────────────────
const PRIVACY_GROUPS: Array<{
  title: string;
  icon: typeof UserIcon;
  fields: Array<{
    key: PrivacyFieldKey;
    label: string;
    description: string;
  }>;
}> = [
  {
    title: "Personal Information",
    icon: UserIcon,
    fields: [
      {
        key: "birth_date_private",
        label: "Birth Date",
        description: "Tampilkan tanggal lahir kamu ke pengguna lain.",
      },
      {
        key: "location_private",
        label: "Location",
        description: "Tampilkan lokasi kamu ke pengguna lain.",
      },
      {
        key: "website_private",
        label: "Website",
        description: "Tampilkan website kamu ke pengguna lain.",
      },
      {
        key: "bio_private",
        label: "Bio",
        description: "Tampilkan bio kamu ke pengguna lain.",
      },
      {
        key: "description_private",
        label: "Description",
        description: "Tampilkan deskripsi kamu ke pengguna lain.",
      },
    ],
  },
  {
    title: "Connections",
    icon: Users,
    fields: [
      {
        key: "followers_count_private",
        label: "Followers Count",
        description: "Tampilkan jumlah pengikut kamu ke pengguna lain.",
      },
      {
        key: "followers_list_private",
        label: "Followers List",
        description: "Tampilkan daftar pengikut kamu ke pengguna lain.",
      },
      {
        key: "following_count_private",
        label: "Following Count",
        description: "Tampilkan jumlah yang kamu ikuti ke pengguna lain.",
      },
      {
        key: "following_list_private",
        label: "Following List",
        description: "Tampilkan daftar yang kamu ikuti ke pengguna lain.",
      },
    ],
  },
];

const ALL_KEYS: PrivacyFieldKey[] = PRIVACY_GROUPS.flatMap((g) =>
  g.fields.map((f) => f.key)
);

// ─── PrivacySection (public, exported) ────────────────────────────────────
export function PrivacySection() {
  const queryClient = useQueryClient();
  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: QK_USER_PRIVACY,
    queryFn: getMyPrivacy,
    staleTime: 0,
    retry: 1,
    throwOnError: false,
  });

  // ── Local edit state ──
  const [local, setLocal] = useState<PrivacySettings>(DEFAULT_PRIVACY);
  const [original, setOriginal] = useState<PrivacySettings>(DEFAULT_PRIVACY);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (data && !initialized) {
      setLocal({ ...DEFAULT_PRIVACY, ...data });
      setOriginal({ ...DEFAULT_PRIVACY, ...data });
      setInitialized(true);
    }
  }, [data, initialized]);

  const changes: Partial<PrivacySettings> = useMemo(() => {
    const diff: Partial<PrivacySettings> = {};
    for (const key of ALL_KEYS) {
      if (local[key] !== original[key]) {
        diff[key] = local[key];
      }
    }
    return diff;
  }, [local, original]);

  const changeCount = Object.keys(changes).length;
  const hasChanges = changeCount > 0;

  const saveMutation = useMutation({
    mutationFn: (payload: Partial<PrivacySettings>) =>
      updateMyPrivacy(payload),
    onSuccess: (freshData) => {
      queryClient.setQueryData(QK_USER_PRIVACY, freshData);
      setLocal({ ...DEFAULT_PRIVACY, ...freshData });
      setOriginal({ ...DEFAULT_PRIVACY, ...freshData });
      toast.success("Pengaturan privacy berhasil disimpan");
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal menyimpan pengaturan privacy.";
      toast.error(msg);
    },
  });

  function handleToggle(key: PrivacyFieldKey, value: boolean) {
    if (saveMutation.isPending) return;
    setLocal((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    if (!hasChanges || saveMutation.isPending) return;
    saveMutation.mutate(changes);
  }

  function handleReset() {
    if (saveMutation.isPending) return;
    setLocal(original);
  }

  // ── Loading state ──
  if (isLoading) {
    return <PrivacySectionSkeleton />;
  }

  // ── Error state ──
  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center rounded-xl border border-dashed border-rose-200 dark:border-rose-900/50">
        <div className="rounded-full bg-rose-100 dark:bg-rose-950/50 p-4">
          <AlertCircle className="h-8 w-8 text-rose-500" />
        </div>
        <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
          Gagal memuat pengaturan privacy
        </p>
        <Button variant="outline" size="sm" onClick={() => refetch()}>
          <Loader2 className="h-4 w-4" />
          Coba lagi
        </Button>
      </div>
    );
  }

  // ── Main view ──
  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-orange-100 dark:bg-orange-500/15 p-2 shrink-0">
          <Shield className="h-5 w-5 text-orange-500" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-zinc-50">
            Privacy Settings
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 max-w-xl">
            Kontrol siapa yang bisa melihat informasi profile kamu. Toggle
            <span className="font-medium text-zinc-700 dark:text-zinc-300"> ON </span>
            untuk membuat field private (hanya kamu yang bisa lihat), toggle
            <span className="font-medium text-zinc-700 dark:text-zinc-300"> OFF </span>
            untuk membuat field public.
          </p>
        </div>
      </div>

      {/* Groups */}
      {PRIVACY_GROUPS.map((group) => {
        const GroupIcon = group.icon;
        return (
          <section
            key={group.title}
            className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
          >
            {/* Group header */}
            <div className="flex items-center gap-2 px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/30">
              <GroupIcon className="h-3.5 w-3.5 text-orange-500 shrink-0" />
              <h3 className="text-[11px] font-semibold tracking-wider uppercase text-zinc-500 dark:text-zinc-400">
                {group.title}
              </h3>
            </div>

            {/* Fields */}
            {group.fields.map((field, i) => {
              const value = local[field.key];
              const isLast = i === group.fields.length - 1;
              const isDirty =
                local[field.key] !== original[field.key];

              return (
                <div
                  key={field.key}
                  className={cn(
                    "flex items-start justify-between gap-4 px-6 py-5",
                    !isLast && "border-b border-zinc-200 dark:border-zinc-800"
                  )}
                >
                  <div className="min-w-0">
                    <h4 className="text-sm font-medium text-zinc-950 dark:text-zinc-50 flex items-center gap-1.5">
                      {field.label}
                      {isDirty && (
                        <span
                          aria-label="Unsaved change"
                          title="Perubahan belum disimpan"
                          className="inline-block h-1.5 w-1.5 rounded-full bg-orange-500"
                        />
                    )}
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                      {field.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0 self-center">
                    <span
                      className={cn(
                        "text-xs font-medium tabular-nums transition-colors",
                        value
                          ? "text-zinc-400 dark:text-zinc-500"
                          : "text-orange-600 dark:text-orange-400"
                      )}
                    >
                      {value ? "Private" : "Public"}
                    </span>
                    <Switch
                      checked={value}
                      onCheckedChange={(checked) =>
                        handleToggle(field.key, checked)
                      }
                      disabled={saveMutation.isPending}
                      aria-label={`Toggle ${field.label} privacy`}
                    />
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      {/* Footer: dirty count + Reset / Save */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {hasChanges
            ? `${changeCount} perubahan belum disimpan`
            : "Tidak ada perubahan"}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleReset}
            disabled={!hasChanges || saveMutation.isPending}
          >
            Reset
          </Button>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!hasChanges || saveMutation.isPending}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {saveMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            {saveMutation.isPending ? "Menyimpan..." : "Simpan Perubahan"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Skeleton ─────────────────────────────────────────────────────────────
function PrivacySectionSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3">
        <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-3 w-72" />
        </div>
      </div>
      {Array.from({ length: 2 }).map((_, gi) => (
        <div
          key={gi}
          className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
        >
          <Skeleton className="h-10 w-full" />
          {Array.from({ length: gi === 0 ? 5 : 4 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "flex items-start justify-between gap-4 px-6 py-5",
                i < (gi === 0 ? 4 : 3) &&
                  "border-b border-zinc-200 dark:border-zinc-800"
              )}
            >
              <div className="flex flex-col gap-1.5 flex-1">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-56" />
              </div>
              <Skeleton className="h-5 w-16 rounded-md" />
              <Skeleton className="h-6 w-11 rounded-full" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
