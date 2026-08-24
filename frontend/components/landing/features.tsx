"use client";

import { motion, type Variants } from "framer-motion";
import { PenLine, BookOpen, Users } from "lucide-react";

const FEATURES = [
  {
    icon: PenLine,
    title: "Write & Publish",
    description:
      "Compose chapters in our editor, publish serially or all at once, and watch your readership grow with each release.",
  },
  {
    icon: BookOpen,
    title: "Read Anywhere",
    description:
      "Discover stories from new and established voices. Save bookmarks, leave comments, and read across all your devices.",
  },
  {
    icon: Users,
    title: "Build Your Audience",
    description:
      "Engage with readers through comments and reactions. Build a following and turn readers into loyal fans.",
  },
];

const PARENT: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

const CARD: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
  },
};

export function Features() {
  return (
    <section className="relative bg-white dark:bg-zinc-950 border-y border-zinc-200 dark:border-zinc-800">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <p className="text-xs font-semibold tracking-widest uppercase text-orange-600 dark:text-orange-500">
            Features
          </p>
          <h2 className="mt-3 text-balance text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            Everything you need to tell your story
          </h2>
          <p className="mt-4 text-lg text-zinc-600 dark:text-zinc-400">
            A complete platform built for writers and readers, from first
            draft to last chapter.
          </p>
        </div>

        <motion.div
          variants={PARENT}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-50px" }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8"
        >
          {FEATURES.map((feature) => (
            <motion.div key={feature.title} variants={CARD}>
              {/* Gradient border wrapper */}
              <div className="group relative rounded-xl bg-gradient-to-br from-orange-200 to-transparent p-px dark:from-orange-500/20 dark:to-transparent transition-all hover:from-orange-300 hover:to-transparent dark:hover:from-orange-500/40">
                <div className="flex flex-col items-start gap-4 p-6 rounded-[11px] h-full bg-white dark:bg-zinc-900 transition-all group-hover:shadow-xl group-hover:shadow-orange-500/10 group-hover:ring-2 group-hover:ring-orange-500/20 group-hover:-translate-y-1">
                  <div className="flex items-center justify-center h-12 w-12 rounded-full bg-gradient-to-br from-orange-400 to-orange-600 text-white shadow-sm transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                    <feature.icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">
                    {feature.title}
                  </h3>
                  <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {feature.description}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
