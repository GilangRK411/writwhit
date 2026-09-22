export interface ReadingProgressData {
  progress: number;
  scrollY: number;
  time: number;
}

const KEY_PREFIX = "reading-progress:";
const DEFAULT_DATA: ReadingProgressData = {
  progress: 0,
  scrollY: 0,
  time: 0,
};

function buildKey(chapterId: string): string {
  return `${KEY_PREFIX}${chapterId}`;
}

export function readReadingProgress(chapterId: string): ReadingProgressData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(buildKey(chapterId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReadingProgressData>;
    return {
      progress: typeof parsed.progress === "number" ? parsed.progress : 0,
      scrollY: typeof parsed.scrollY === "number" ? parsed.scrollY : 0,
      time: typeof parsed.time === "number" ? parsed.time : 0,
    };
  } catch {
    return null;
  }
}

export function writeReadingProgress(
  chapterId: string,
  partial: Partial<ReadingProgressData>
): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readReadingProgress(chapterId) ?? DEFAULT_DATA;
    const merged: ReadingProgressData = { ...existing, ...partial };
    window.localStorage.setItem(buildKey(chapterId), JSON.stringify(merged));
  } catch {
  }
}

export function clearReadingProgress(chapterId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(buildKey(chapterId));
  } catch {
  }
}