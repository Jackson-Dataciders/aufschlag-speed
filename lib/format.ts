/** German number formatting with a fixed number of decimals. */
export function formatNumber(value: number, decimals: number): string {
  return value.toLocaleString("de-DE", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Seconds with three decimals, e.g. "1,234 s". */
export function formatSeconds(value: number): string {
  return `${formatNumber(value, 3)} s`;
}
