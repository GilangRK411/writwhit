"use client";

import { useState, useSyncExternalStore } from "react";
import { Loader2 } from "lucide-react";
import { Navbar } from "@/components/layouts/navbar";
import { useAuthStore } from "@/stores/auth-store";
import { cn } from "@/lib/utils";
import { EmailSection } from "@/components/user-setting/email-section";
import { PasswordSection } from "@/components/user-setting/password-section";
import {
  UsernameSection,
  BirthDateSection,
} from "@/components/user-setting/username-birthday-section";
import { PrivacySection } from "@/components/user-setting/privacy-section";
import { ContentPreferencesSection } from "@/components/user-setting/content-preferences-section";

// ─── Hydration guard ─────────────────────────────────────────────────────
function subscribe(callback: () => void) {
  const unsub1 = useAuthStore.subscribe(callback);
  const unsub2 = useAuthStore.persist.onFinishHydration?.(callback);
  return () => {
    unsub1();
    unsub2?.();
  };
}
function getHydrated() {
  return useAuthStore.persist.hasHydrated();
}
function getServerHydrated() {
  return false;
}

// ─── Types & helpers ─────────────────────────────────────────────────────
type SettingsTab = "account" | "privacy" | "preferensi" | "notifications";

const TABS: { value: SettingsTab; label: string }[] = [
  { value: "account", label: "Account" },
  { value: "privacy", label: "Privacy" },
  { value: "preferensi", label: "Content Preferences" },
  { value: "notifications", label: "Notifications" },
];

// ─── Inline sub-components (private to this page) ────────────────────────
function EmptyTab({ name }: { name: string }) {
  return (
    <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 px-6 py-16 text-center">
      <h3 className="text-sm font-medium text-zinc-700 dark:text-zinc-200">
        {name} — coming soon
      </h3>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
        This section is still being worked on.
      </p>
    </section>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────
export default function SettingPage() {
  const hydrated = useSyncExternalStore(
    subscribe,
    getHydrated,
    getServerHydrated
  );
  const user = useAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");

  return (
    <>
      <Navbar />
      <main className="flex-1 bg-zinc-50 dark:bg-zinc-950">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
          {/* ── Page header ── */}
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Settings
          </h1>

          {/* ── Tabs nav ── */}
          <div className="mt-6 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
              {TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveTab(tab.value)}
                  aria-current={activeTab === tab.value}
                  className={cn(
                    "relative h-11 flex items-center text-sm font-medium transition-colors -mb-px border-b-2 whitespace-nowrap",
                    activeTab === tab.value
                      ? "border-orange-500 text-zinc-950 dark:text-zinc-50"
                      : "border-transparent text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* ── Tab content ── */}
          <div className="mt-8">
            {!hydrated ? (
              <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 flex items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
              </div>
            ) : activeTab === "account" ? (
              <section className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
                {/* Section label */}
                <div className="px-6 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/30">
                  <h2 className="text-[11px] font-semibold tracking-wider uppercase text-zinc-500 dark:text-zinc-400">
                    Profile{" "}
                    <span className="text-zinc-400 dark:text-zinc-500 font-normal normal-case tracking-normal">
                      (Account)
                    </span>
                  </h2>
                </div>

                {/* Username — editable via inline dialog (see UsernameSection) */}
                <UsernameSection user={user} />

                {/* Email Address */}
                <EmailSection user={user} />

                {/* Password */}
                <PasswordSection />

                {/* Birth Date. */}
                <BirthDateSection user={user} />
              </section>
            ) : activeTab === "privacy" ? (
              <PrivacySection />
            ) : activeTab === "preferensi" ? (
              <ContentPreferencesSection user={user} />
            ) : (
              <EmptyTab name="Notifications" />
            )}
          </div>
        </div>
      </main>
    </>
  );
}
