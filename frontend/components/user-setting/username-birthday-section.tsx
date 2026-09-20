"use client";

import { useState, useEffect } from "react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DAYS } from "@/components/common/list-day";
import { MONTHS } from "@/components/common/list-month";
import { YEARS } from "@/components/common/list-year";
import { useAuthStore } from "@/stores/auth-store";
import { getMe, updateMyProfile } from "@/lib/api/users";
import { ApiError, type UserResponse } from "@/types/api";

// ─── UsernameSection (public, exported) ────────────────────────────────────
export function UsernameSection({
  user,
}: {
  user?: UserResponse | null;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-zinc-200 dark:border-zinc-800">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
          Username
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Edit your username.
        </p>
      </div>
      <div className="shrink-0 self-center">
        <UsernameEditDialog currentUsername={user?.username ?? ""} />
      </div>
    </div>
  );
}

// ─── BirthDateSection (public, exported) ───────────────────────────────────
export function BirthDateSection({
  user,
}: {
  user?: UserResponse | null;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-6 py-5">
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
          Birth Date
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
          Edit your birth date.
        </p>
      </div>
      <div className="shrink-0 self-center">
        <BirthDateEditDialog currentBirthDate={user?.birth_date} />
      </div>
    </div>
  );
}

// ─── UsernameEditDialog (internal) ─────────────────────────────────────────
function UsernameEditDialog({
  currentUsername,
}: {
  currentUsername: string;
}) {
  const [open, setOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [confirmUsername, setConfirmUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setNewUsername("");
      setConfirmUsername("");
      setError(null);
    }
  }, [open]);

  function handleOpenChange(next: boolean) {
    if (saving) return;
    setOpen(next);
  }

  async function handleSubmit() {
    const trimmed = newUsername.trim();
    const confirmTrimmed = confirmUsername.trim();

    if (!trimmed) {
      setError("Username baru tidak boleh kosong.");
      return;
    }
    if (trimmed.length < 3) {
      setError("Username minimal 3 karakter.");
      return;
    }
    if (trimmed.length > 30) {
      setError("Username maksimal 30 karakter.");
      return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(trimmed)) {
      setError("Username hanya boleh berisi huruf, angka, dan underscore.");
      return;
    }
    if (trimmed !== confirmTrimmed) {
      setError("Konfirmasi username tidak cocok.");
      return;
    }
    if (trimmed === currentUsername) {
      setError("Username baru sama dengan username saat ini.");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await updateMyProfile({ username: trimmed });
      const freshUser = await getMe();
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, ...freshUser } : state.user,
      }));
      setOpen(false);
      toast.success("Username berhasil diperbarui");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal memperbarui username.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="text-sm text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 hover:text-orange-600 dark:hover:text-orange-400 transition-colors group/edit"
          aria-label="Edit username"
        >
          @{currentUsername || "-"}
          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500 group-hover/edit:text-orange-500" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ubah Username</DialogTitle>
          <DialogDescription>
            Masukkan username baru dan konfirmasi. Username hanya boleh berisi huruf, angka, dan underscore.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-username">Username baru</Label>
            <Input
              id="new-username"
              type="text"
              value={newUsername}
              onChange={(e) => {
                setNewUsername(e.target.value);
                if (error) setError(null);
              }}
              placeholder={currentUsername ? `@${currentUsername}` : "new_username"}
              disabled={saving}
              maxLength={30}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter" && !saving) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirm-username">Konfirmasi username</Label>
            <Input
              id="confirm-username"
              type="text"
              value={confirmUsername}
              onChange={(e) => {
                setConfirmUsername(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Ulangi username baru"
              disabled={saving}
              maxLength={30}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !saving) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={saving}
          >
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saving || !newUsername.trim() || !confirmUsername.trim()}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── BirthDateEditDialog (internal) ────────────────────────────────────────
function BirthDateEditDialog({
  currentBirthDate,
}: {
  currentBirthDate?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const init = parseBirthDate(currentBirthDate);
      setDay(init?.day ?? "");
      setMonth(init?.month ?? "");
      setYear(init?.year ?? "");
      setError(null);
    }
  }, [open]);

  function handleOpenChange(next: boolean) {
    if (saving) return;
    setOpen(next);
  }

  async function handleSubmit() {
    const hasDay = !!day;
    const hasMonth = !!month;
    const hasYear = !!year;

    if (
      (hasDay || hasMonth || hasYear) &&
      (!hasDay || !hasMonth || !hasYear)
    ) {
      setError("Pilih tanggal, bulan, dan tahun, atau kosongkan semua untuk hapus.");
      return;
    }

    if (hasDay && hasMonth && hasYear) {
      const dayNum = Number(day);
      const monthNum = Number(month);
      const yearNum = Number(year);
      const maxDay = new Date(yearNum, monthNum, 0).getDate();
      if (dayNum < 1 || dayNum > maxDay) {
        setError(`Tanggal tidak valid untuk bulan terpilih (maks ${maxDay}).`);
        return;
      }
    }

    setError(null);
    const isoDate =
      hasDay && hasMonth && hasYear
        ? `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`
        : null;

    setSaving(true);
    try {
      await updateMyProfile({ birth_date: isoDate });
      const freshUser = await getMe();
      useAuthStore.setState((state) => ({
        user: state.user ? { ...state.user, ...freshUser } : state.user,
      }));
      setOpen(false);
      toast.success("Tanggal lahir berhasil diperbarui");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.code === 0
            ? "Server tidak dapat dijangkau."
            : err.message
          : "Gagal memperbarui tanggal lahir.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="text-sm text-zinc-700 dark:text-zinc-300 flex items-center gap-1.5 hover:text-orange-600 dark:hover:text-orange-400 transition-colors group/edit"
          aria-label="Edit birth date"
        >
          {formatBirthDate(currentBirthDate)}
          <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 dark:text-zinc-500 group-hover/edit:text-orange-500" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Ubah Tanggal Lahir</DialogTitle>
          <DialogDescription>
            Pilih tanggal, bulan, dan tahun lahir kamu.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3 py-2">
          <div className="grid grid-cols-3 gap-2">
            {/* Day */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bd-day">Tanggal</Label>
              <Select value={day} onValueChange={setDay} disabled={saving}>
                <SelectTrigger id="bd-day">
                  <SelectValue placeholder="DD" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {DAYS.map((d) => (
                    <SelectItem key={d.value} value={d.value}>
                      {d.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Month */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bd-month">Bulan</Label>
              <Select value={month} onValueChange={setMonth} disabled={saving}>
                <SelectTrigger id="bd-month">
                  <SelectValue placeholder="MM" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {MONTHS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Year */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="bd-year">Tahun</Label>
              <Select value={year} onValueChange={setYear} disabled={saving}>
                <SelectTrigger id="bd-year">
                  <SelectValue placeholder="YYYY" />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {YEARS.map((y) => (
                    <SelectItem key={y.value} value={y.value}>
                      {y.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={saving}
          >
            Batal
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="bg-orange-500 hover:bg-orange-600 text-white"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {saving ? "Menyimpan..." : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────
function formatBirthDate(iso?: string | null): string {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  } catch {
    return iso;
  }
}

function parseBirthDate(
  iso?: string | null
): { day: string; month: string; year: string } | null {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(iso);
  if (m) {
    return {
      year: m[1],
      month: String(Number(m[2])),
      day: String(Number(m[3])),
    };
  }
  const m2 = /^(\d{1,2})-(\d{1,2})-(\d{4})/.exec(iso);
  if (m2) {
    return {
      day: String(Number(m2[1])),
      month: String(Number(m2[2])),
      year: m2[3],
    };
  }
  const d = new Date(iso);
  if (!isNaN(d.getTime())) {
    return {
      year: String(d.getFullYear()),
      month: String(d.getMonth() + 1),
      day: String(d.getDate()),
    };
  }
  return null;
}
