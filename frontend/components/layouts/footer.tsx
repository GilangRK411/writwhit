"use client";

import Link from "next/link";
import { Twitter, Github, Instagram } from "lucide-react";
import { Logo } from "@/components/landing/logo";
import { DotGridPattern } from "@/components/landing/patterns";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Browse", href: "/" },
      { label: "Categories", href: "/" },
      { label: "Tags", href: "/" },
      { label: "Create", href: "/register" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: "/" },
      { label: "Contact", href: "/" },
      { label: "Careers", href: "/" },
      { label: "Blog", href: "/" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Help Center", href: "/" },
      { label: "Privacy", href: "/" },
      { label: "Terms", href: "/" },
      { label: "API", href: "/" },
    ],
  },
];

const SOCIALS = [
  { icon: Twitter, label: "Twitter", href: "/" },
  { icon: Github, label: "GitHub", href: "/" },
  { icon: Instagram, label: "Instagram", href: "/" },
];

export function Footer() {
  return (
    <footer className="mt-auto relative bg-zinc-950 text-zinc-400">
      {/* Top gradient border */}
      <div
        aria-hidden
        className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-orange-500 via-orange-400 to-orange-600"
      />
      {/* Dot grid pattern at low opacity over the dark footer */}
      <DotGridPattern className="text-zinc-800/60" />
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 pt-14">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 lg:gap-12">
          {/* Brand column */}
          <div className="col-span-2 md:col-span-1">
            <Logo size="sm" onDark />
            <p className="mt-4 text-sm text-zinc-500 leading-relaxed max-w-xs">
              Read &amp; Write Stories That Matter.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h3 className="text-sm font-semibold text-zinc-50 tracking-wide uppercase">
                {col.title}
              </h3>
              <ul className="mt-4 space-y-2">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-zinc-400 hover:text-orange-500 transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 pt-8 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-sm text-zinc-500">
            &copy; 2024 WritWhit. All rights reserved.
          </p>
          <div className="flex items-center gap-1">
            {SOCIALS.map((social) => (
              <Link
                key={social.label}
                href={social.href}
                aria-label={social.label}
                className="text-zinc-500 hover:text-orange-400 hover:bg-zinc-800 rounded-full p-2 transition-colors"
              >
                <social.icon className="h-5 w-5" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
