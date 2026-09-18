export interface YearOption {
  value: string;
  label: string;
}

const CURRENT_YEAR = new Date().getFullYear();
const MIN_YEAR = 1900;

export const YEARS: YearOption[] = Array.from(
  { length: CURRENT_YEAR - MIN_YEAR + 1 },
  (_, i) => {
    const year = CURRENT_YEAR - i;
    return { value: String(year), label: String(year) };
  }
);