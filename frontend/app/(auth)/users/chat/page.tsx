"use client";

import { Navbar } from "@/components/layouts/navbar";

// ─── ChatPage (dummy) ─────────────────────────────────────────────────────
export default function ChatPage() {
  return (
    <>
      <Navbar />
      <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          {/* Empty for now — content will be added in a future iteration. */}
        </div>
      </main>
    </>
  );
}
