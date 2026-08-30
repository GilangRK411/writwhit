/**
 * Centered layout for the login page only.
 *
 * Why a per-page layout: in earlier scaffold the (auth) route group had a
 * centered `min-h-screen flex items-center justify-center` wrapper applied
 * to EVERY child route. That was fine when (auth) only contained /login and
 * /register, but adding a full-width page (e.g. /book/:bookId) under (auth)
 * would inherit the centered layout — wrong for a content-heavy page.
 *
 * Solution: drop the (auth)/layout.tsx entirely. Login and register each get
 * their own centered layout (this file + register/layout.tsx). The book
 * detail page lives at (auth)/book/[bookId]/page.tsx and uses the root
 * layout directly (full-width, navbar + sticky footer).
 */
export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 px-4 py-12 sm:py-16">
      {children}
    </div>
  );
}
