export const ROUTES = {
  HOME: "/",
  LOGIN: "/login",
  REGISTER: "/register",
  CREATE_BOOK: "/create-book",
  CREATE_BOOK_CHAPTER: "/create-chapter",
  SETTING: "/users/setting",
  CHAT: "/users/chat", 
  VERIFY_EMAIL: "/verify-email",
} as const;

// In-page anchors; these do not trigger a full reload.
export const ANCHORS = {
  BOOK_CHAPTERS: "#chapters",
} as const;

// Dynamic frontend paths.
export function buildBookPath(bookId: string | number): string {
  return `/books/${bookId}`;
}

export function buildChapterPath(chapterId: string | number): string {
  return `/chapters/${chapterId}`;
}

export function buildUserPath(username: string): string {
  return `/users/${encodeURIComponent(username)}`;
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

// Full browser reload navigation.
export function navigate(
  path: string,
  options: { replace?: boolean } = {}
): void {
  if (!isBrowser()) return;

  if (options.replace) {
    window.location.replace(path);
  } else {
    window.location.href = path;
  }
}

// Reload the current page.
export function reloadPage(): void {
  if (!isBrowser()) return;
}

export function navigateToHome(): void {
  navigate(ROUTES.HOME, { replace: true });
}

export function navigateToLogin(): void {
  navigate(ROUTES.LOGIN);
}

export function navigateToRegister(): void {
  navigate(ROUTES.REGISTER);
}

export function navigateToCreateBook(): void {
  navigate(ROUTES.CREATE_BOOK);
}

export function navigateToCreateBookChapter(): void {
  navigate(ROUTES.CREATE_BOOK_CHAPTER);
}

export function navigateToSetting(): void {
  navigate(ROUTES.SETTING);
}

export function navigateToBook(bookId: string | number): void {
  navigate(buildBookPath(bookId));
}

export function navigateToChapter(chapterId: string | number): void {
  navigate(buildChapterPath(chapterId));
}

export function navigateToUser(username: string): void {
  navigate(buildUserPath(username));
}