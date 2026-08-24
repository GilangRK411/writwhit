"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { BookOpen, Sparkles, Feather } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CTA() {
  return (
    <section className="relative bg-zinc-50 dark:bg-zinc-900/40 border-t border-zinc-200 dark:border-zinc-800">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-orange-500 via-orange-600 to-rose-600 px-6 py-16 sm:px-16 sm:py-20 text-center shadow-lg">
          {/* decorative gradient blobs */}
          <div
            aria-hidden
            className="absolute -top-24 -left-24 h-72 w-72 rounded-full bg-white/10 blur-3xl"
          />
          <div
            aria-hidden
            className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-rose-300/20 blur-3xl"
          />

          {/* floating decorative icons inside the panel */}
          <motion.div
            aria-hidden
            className="absolute top-10 left-[12%] text-white/10"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
          >
            <BookOpen className="h-10 w-10" />
          </motion.div>
          <motion.div
            aria-hidden
            className="absolute bottom-16 right-[14%] text-white/10"
            animate={{ y: [0, 6, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", delay: 0.4 }}
          >
            <Sparkles className="h-8 w-8" />
          </motion.div>
          <motion.div
            aria-hidden
            className="absolute top-1/3 right-[8%] text-white/10"
            animate={{ y: [0, 10, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
          >
            <Feather className="h-9 w-9" />
          </motion.div>

          <div className="relative flex flex-col items-center gap-6">
            <h2 className="text-balance text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white">
              Start Your Story Today
            </h2>
            <p className="text-lg text-white/90 max-w-xl">
              Join thousands of writers and readers on WritWhit. Your first
              chapter is one click away.
            </p>
            <Button
              asChild
              size="lg"
              className="bg-white text-orange-600 hover:bg-orange-50 shadow-sm hover:shadow-lg hover:scale-105 transition-all"
            >
              <Link href="/register">Get Started for Free</Link>
            </Button>
          </div>

          {/* Decorative wave at bottom of panel */}
          <svg
            aria-hidden="true"
            className="absolute bottom-0 left-0 w-full text-white/10"
            viewBox="0 0 1440 80"
            preserveAspectRatio="none"
          >
            <path
              fill="currentColor"
              d="M0,40 C240,80 480,0 720,32 C960,64 1200,16 1440,48 L1440,80 L0,80 Z"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
