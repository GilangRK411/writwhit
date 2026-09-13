"use client";

import { Loader2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EditNavbarProps {
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  hasChanges: boolean;
}

export function EditNavbar({ onSave, onCancel, saving, hasChanges }: EditNavbarProps) {
  return (
    <header className="sticky top-0 z-50 w-full bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-end gap-3">
        <h1 className="text-sm font-semibold text-zinc-700 dark:text-zinc-200 mr-auto">
          Edit Profil
        </h1>

        <Button
          variant="ghost"
          size="sm"
          onClick={onCancel}
          disabled={saving}
          className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 gap-1.5"
        >
          <X className="h-4 w-4" />
          <span className="text-sm">Cancel</span>
        </Button>

        <Button
          size="sm"
          onClick={onSave}
          disabled={saving || !hasChanges}
          className="bg-orange-500 hover:bg-orange-600 text-white gap-1.5"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          <span className="text-sm">Save</span>
        </Button>
      </div>
    </header>
  );
}
