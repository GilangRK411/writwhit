"use client";

import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import { Logo } from "@/components/landing/logo";
import { ThemeToggle } from "@/components/layouts/theme-toggle";
import { ROUTES } from "@/lib/router";

export function PublicNavbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 transition-shadow",
        scrolled && "shadow-sm"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Logo size="md" />

        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-3">
          <a
            href={ROUTES.HOME}
            className="relative px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-50 transition-colors
            after:absolute after:bottom-1 after:left-3 after:right-3 after:h-0.5 after:w-0 after:bg-orange-500 after:transition-all hover:after:w-[calc(100%-1.5rem)]"
          >
            About Us
          </a>
          <Button asChild variant="outline" size="sm" className="border-zinc-300 dark:border-zinc-700">
            <a href={ROUTES.LOGIN}>Sign In</a>
          </Button>
          <Button
            asChild
            size="sm"
            className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all"
          >
            <a href={ROUTES.REGISTER}>Get Started</a>
          </Button>
          <ThemeToggle />
        </nav>

        {/* Mobile nav */}
        <div className="flex md:hidden items-center gap-1">
          <ThemeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Navigate WritWhit — sign in or create an account.</SheetDescription>
              <div className="flex flex-col gap-4 p-6">
                <SheetClose asChild>
                  <Logo size="md" />
                </SheetClose>
                <SheetClose asChild>
                  <a
                    href={ROUTES.HOME}
                    className="text-base font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-50 transition-colors py-2"
                  >
                    About Us
                  </a>
                </SheetClose>
                <SheetClose asChild>
                  <Button asChild variant="outline" className="w-full border-zinc-300 dark:border-zinc-700">
                    <a href={ROUTES.LOGIN}>Sign In</a>
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button
                    asChild
                    className="w-full bg-orange-500 hover:bg-orange-600 text-white"
                  >
                    <a href={ROUTES.REGISTER}>Get Started</a>
                  </Button>
                </SheetClose>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
