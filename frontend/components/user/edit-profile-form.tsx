"use client";

import { Globe } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { COUNTRIES } from "@/components/common/countries";

interface EditProfileFormProps {
  bio: string;
  location: string;
  website: string;
  onBioChange: (value: string) => void;
  onLocationChange: (value: string) => void;
  onWebsiteChange: (value: string) => void;
}

export function EditProfileForm({
  bio,
  location,
  website,
  onBioChange,
  onLocationChange,
  onWebsiteChange,
}: EditProfileFormProps) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <h2 className="text-lg font-bold text-zinc-950 dark:text-zinc-50">
          Detail Profil
        </h2>

        {/* Description */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="edit-bio" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Deskripsi
          </Label>
          <Textarea
            id="edit-bio"
            value={bio}
            onChange={(e) => onBioChange(e.target.value.slice(0, 500))}
            placeholder="Ceritakan sedikit tentang dirimu..."
            rows={3}
            className="resize-none"
            maxLength={500}
          />
          <div className="flex justify-end">
            <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
              {bio.length}/500
            </span>
          </div>
        </div>

        {/* Location (country dropdown) */}
        <div className="flex flex-col gap-2">
          <Label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Lokasi
          </Label>
          <Select
            value={location || "__none__"}
            onValueChange={(v) => onLocationChange(v === "__none__" ? "" : v)}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="Pilih negara" />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value="__none__">Tidak dipilih</SelectItem>
              {COUNTRIES.map((country) => (
                <SelectItem key={country.value} value={country.value}>
                  {country.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Website */}
        <div className="flex flex-col gap-2">
          <Label htmlFor="edit-website" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Website
          </Label>
          <div className="relative">
            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
            <Input
              id="edit-website"
              type="text"
              value={website}
              onChange={(e) => onWebsiteChange(e.target.value.slice(0, 200))}
              placeholder="https://contoh.com"
              className="pl-9"
              maxLength={200}
            />
          </div>
        </div>
      </div>
    </div>
  );
}