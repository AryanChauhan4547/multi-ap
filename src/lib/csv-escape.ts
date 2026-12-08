/** Prevents CSV/spreadsheet formula injection (=, +, -, @, tab, CR) on export. */
export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`
  }
  return neutralized
}
