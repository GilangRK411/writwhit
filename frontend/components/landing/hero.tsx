"use client";

import { motion, type Variants } from "framer-motion";
import { BookOpen, Sparkles, Feather, PenLine, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/landing/logo";
import { DotGridPattern } from "@/components/landing/patterns";
import { ROUTES } from "@/lib/router";

// MARKETING_STATS: illustrative figures — replace with real counts when backend is wired.
const STATS = [
  { icon: PenLine, label: "10k+ Writers" },
  { icon: BookOpen, label: "50k+ Stories" },
  { icon: Users, label: "1M+ Readers" },
];

const FLOAT_EASE: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } },
};

const ITEM: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] },
  },
};

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      {/* Stronger warm gradient: amber tint fading into white */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-gradient-to-b from-orange-50/80 via-amber-50/40 to-white dark:from-zinc-900 dark:via-zinc-950 dark:to-zinc-950"
      />
      {/* Soft orange glow */}
      <div
        aria-hidden
        className="absolute -top-32 right-1/4 -z-10 h-72 w-72 rounded-full bg-orange-400/20 blur-3xl dark:bg-orange-500/10"
      />

      {/* Dot grid — top-right, fades out */}
      <DotGridPattern className="text-orange-200/40 dark:text-orange-500/[0.08]" />
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 h-2/3 -z-10 bg-gradient-to-b from-transparent to-white dark:to-zinc-950"
      />

      {/* Floating decorative icons */}
      <motion.div
        aria-hidden
        className="absolute top-32 left-[8%] text-orange-300/40 dark:text-orange-500/10"
        animate={{ y: [0, -8, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
      >
        <BookOpen className="h-10 w-10" />
      </motion.div>
      <motion.div
        aria-hidden
        className="absolute top-48 right-[10%] text-orange-300/40 dark:text-orange-500/10"
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}
      >
        <Sparkles className="h-8 w-8" />
      </motion.div>
      <motion.div
        aria-hidden
        className="absolute bottom-24 left-[14%] text-orange-300/30 dark:text-orange-500/10"
        animate={{ y: [0, 10, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}
      >
        <Feather className="h-9 w-9" />
      </motion.div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-24 sm:pt-28 sm:pb-32">
        <motion.div
          variants={FLOAT_EASE}
          initial="hidden"
          animate="show"
          className="flex flex-col items-center text-center gap-8 max-w-3xl mx-auto"
        >
          <motion.div variants={ITEM}>
            <Logo size="lg" />
          </motion.div>

          <motion.h1
            variants={ITEM}
            className="text-balance text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50"
          >
            Read &amp; Write Stories That Matter
          </motion.h1>

          <motion.p
            variants={ITEM}
            className="text-lg sm:text-xl text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-2xl"
          >
            Join thousands of writers and readers on WritWhit — your home for
            serialized fiction, novels, and short stories.
          </motion.p>

          <motion.div
            variants={ITEM}
            className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto"
          >
            <Button
              asChild
              size="lg"
              className="bg-orange-500 hover:bg-orange-600 text-white shadow-sm hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/20 active:translate-y-0 transition-all"
            >
              <a href={ROUTES.REGISTER}>Get Started</a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-zinc-300 dark:border-zinc-700 hover:border-orange-300 hover:text-orange-600 dark:hover:text-orange-400 transition-all"
            >
              <a href={ROUTES.HOME}>Browse Books</a>
            </Button>
          </motion.div>

          <motion.p
            variants={ITEM}
            className="text-sm text-zinc-500 dark:text-zinc-500 mt-2"
          >
            Free to join. No credit card required.
          </motion.p>

          {/* Stats row */}
          <motion.div
            variants={ITEM}
            className="mt-2 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm text-zinc-500 dark:text-zinc-400"
          >
            {STATS.map(({ icon: Icon, label }) => (
              <span
                key={label}
                className="inline-flex items-center gap-1.5"
              >
                <Icon className="h-4 w-4 text-orange-500" />
                {label}
              </span>
            ))}
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}