"use client";

import { useEffect, useState } from "react";
import {
  Menu,
  Search,
  PenSquare,
  Bell,
  User,
  MessageCircle,
  Settings,
  LogOut,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription, SheetClose } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Logo } from "@/components/landing/logo";
import { ThemeToggle } from "@/components/layouts/theme-toggle";
import { useAuthStore } from "@/stores/auth-store";
import { logout } from "@/lib/api/auth";
import { ROUTES, navigateToHome, buildUserPath } from "@/lib/router";

export function AuthNavbar() {
  const user = useAuthStore((s) => s.user);
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const displayName = user?.display_name || user?.username || "User";
  const initials = displayName.slice(0, 2).toUpperCase();
  const avatarUrl = user?.avatar_url;

  async function handleLogout() {
    await logout();
    navigateToHome();
  }

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full bg-white/80 dark:bg-zinc-950/80 backdrop-blur-md border-b border-zinc-200 dark:border-zinc-800 transition-shadow",
        scrolled && "shadow-sm"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Logo size="md" />
          {/* Search — desktop */}
          <div className="hidden lg:block relative w-64 xl:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 pointer-events-none" />
            <Input
              type="search"
              placeholder="Search books, authors…"
              className="pl-9 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              aria-label="Search"
            />
          </div>
        </div>

        {/* Right side — desktop */}
        <div className="hidden md:flex items-center gap-2">
          <Button
            asChild
            size="sm"
            className="bg-orange-500 hover:bg-orange-600 text-white hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30 transition-all"
          >
            <a href={ROUTES.CREATE_BOOK}>
              <PenSquare className="h-4 w-4" />
              Create Book
            </a>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            className="relative text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-50"
            aria-label="Notifications"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-white dark:ring-zinc-950" />
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="rounded-full" aria-label="User menu">
                <Avatar>
                  {avatarUrl && (
                    <AvatarImage src={avatarUrl} alt={displayName} />
                  )}
                  <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-xs font-semibold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="flex flex-col">
                <span className="text-sm font-semibold">{displayName}</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 font-normal">
                  @{user?.username ?? "user"}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href={user?.username ? buildUserPath(user.username) : "/"}>
                  <User className="h-4 w-4" />
                  Profile
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={ROUTES.CHAT}>
                  <MessageCircle className="h-4 w-4" />
                  Chat
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href={ROUTES.SETTING}>
                  <Settings className="h-4 w-4" />
                  Settings
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={handleLogout}
                className="text-orange-600 dark:text-orange-500 focus:text-orange-700 dark:focus:text-orange-400"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ThemeToggle />
        </div>

        {/* Right side — mobile */}
        <div className="flex md:hidden items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Search"
            className="text-zinc-600 dark:text-zinc-400"
          >
            <Search className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Notifications"
            className="relative text-zinc-600 dark:text-zinc-400"
          >
            <Bell className="h-5 w-5" />
            <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-white dark:ring-zinc-950" />
          </Button>
          <ThemeToggle />
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Open menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-72">
              <SheetTitle className="sr-only">Menu</SheetTitle>
              <SheetDescription className="sr-only">Account menu for WritWhit.</SheetDescription>
              <div className="flex flex-col gap-4 p-6">
                <SheetClose asChild>
                  <Logo size="md" />
                </SheetClose>
                <div className="flex items-center gap-3 py-3 border-y border-zinc-200 dark:border-zinc-800">
                  <Avatar>
                    {avatarUrl && (
                      <AvatarImage src={avatarUrl} alt={displayName} />
                    )}
                    <AvatarFallback className="bg-orange-100 text-orange-700 dark:bg-orange-500/20 dark:text-orange-400 text-xs font-semibold">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      {displayName}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      @{user?.username ?? "user"}
                    </span>
                  </div>
                </div>
                <SheetClose asChild>
                  <Button
                    asChild
                    className="w-full bg-orange-500 hover:bg-orange-600 text-white"
                  >
                    <a href={ROUTES.CREATE_BOOK}>
                      <PenSquare className="h-4 w-4" />
                      Create Book
                    </a>
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button asChild variant="ghost" className="w-full justify-start text-zinc-700 dark:text-zinc-300">
                    <a href={user?.username ? buildUserPath(user.username) : "/"}>
                      <User className="h-4 w-4" />
                      Profile
                    </a>
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button asChild variant="ghost" className="w-full justify-start text-zinc-700 dark:text-zinc-300">
                    <a href={ROUTES.CHAT}>
                      <MessageCircle className="h-4 w-4" />
                      Chat
                    </a>
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button asChild variant="ghost" className="w-full justify-start text-zinc-700 dark:text-zinc-300">
                    <a href={ROUTES.SETTING}>
                      <Settings className="h-4 w-4" />
                      Settings
                    </a>
                  </Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-orange-600 dark:text-orange-500 border-orange-200 dark:border-orange-900/50"
                    onClick={handleLogout}
                  >
                    <LogOut className="h-4 w-4" />
                    Logout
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
