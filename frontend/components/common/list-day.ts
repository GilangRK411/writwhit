export interface DayOption {
  value: string;
  label: string;
}

export const DAYS: DayOption[] = Array.from({ length: 31 }, (_, i) => {
  const day = i + 1;
  return { value: String(day), label: String(day) };
});
