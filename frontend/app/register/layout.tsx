/**
 * Centered layout for the register page only — same wrapper as
 * login/layout.tsx. Kept separate (not shared) so future full-width pages
 * under (auth) (e.g. /book/:bookId) don't inherit the centered wrapper.
 */
export default function RegisterLayout({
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
