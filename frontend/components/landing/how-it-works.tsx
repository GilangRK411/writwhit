"use client";

import { motion, type Variants } from "framer-motion";
import { UserPlus, PenLine, TrendingUp } from "lucide-react";

const STEPS = [
  {
    number: "01",
    icon: UserPlus,
    title: "Create your account",
    description:
      "Sign up in seconds with a username, email, and password. Pick a display name and start your writing journey.",
  },
  {
    number: "02",
    icon: PenLine,
    title: "Write or discover stories",
    description:
      "Use our editor to publish your chapters, or browse thousands of stories across every genre imaginable.",
  },
  {
    number: "03",
    icon: TrendingUp,
    title: "Build your audience",
    description:
      "Engage with readers through comments, ratings, and reactions. Turn first-time readers into lifelong fans.",
  },
];

const PARENT: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.1 } },
};

const STEP_V: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
  },
};

export function HowItWorks() {
  return (
    <section className="relative bg-zinc-50 dark:bg-zinc-900/40">
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-16">
          <p className="text-xs font-semibold tracking-widest uppercase text-orange-600 dark:text-orange-500">
            How it works
          </p>
          <h2 className="mt-3 text-balance text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            From idea to published story
          </h2>
          <p className="mt-4 text-lg text-zinc-600 dark:text-zinc-400">
            Three simple steps stand between you and your first reader.
          </p>
        </div>

        <motion.div
          variants={PARENT}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-50px" }}
          className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12"
        >
          {STEPS.map((step, i) => (
            <motion.div key={step.number} variants={STEP_V} className="relative">
              {/* connector line on desktop */}
              {i < STEPS.length - 1 && (
                <div
                  aria-hidden
                  className="hidden md:block absolute top-6 left-[60%] right-[-20%] h-0.5 bg-gradient-to-r from-orange-200 via-orange-300 to-orange-200 dark:from-orange-500/30 dark:via-orange-500/50 dark:to-orange-500/30"
                />
              )}
              <div className="flex flex-col items-start gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex items-center justify-center h-12 w-12 rounded-full bg-gradient-to-br from-orange-500 to-orange-600 text-white font-bold shadow-sm">
                    {step.number}
                  </div>
                  <div className="flex items-center justify-center h-10 w-10 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-orange-600 dark:text-orange-500">
                    <step.icon className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="text-xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {step.title}
                </h3>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  {step.description}
                </p>
              </div>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}
