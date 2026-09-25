"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ─── WelcomeHeader ────────────────────────────────────────────────────────
const STORAGE_KEY = "welcome-shown";
const VISIBLE_MS = 1500;
const ANIM_DURATION = 0.4;

export function WelcomeHeader({ displayName }: { displayName: string }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (sessionStorage.getItem(STORAGE_KEY)) return;

    setShow(true);

    const timer = setTimeout(() => {
      setShow(false);
      try {
        sessionStorage.setItem(STORAGE_KEY, "1");
      } catch {
      }
    }, VISIBLE_MS);

    return () => clearTimeout(timer);
  }, []);

  if (!show) return null;

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: -40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -40, opacity: 0 }}
          transition={{ duration: ANIM_DURATION, ease: "easeOut" }}
          className="fixed top-16 left-0 right-0 z-40 h-10 flex items-center justify-center bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800"
        >
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            👋 Hi, {displayName}! Welcome back to WritWhit.
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
