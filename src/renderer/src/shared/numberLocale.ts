function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function getNumberSeparators(locale: string): { decimal: string; group: string } {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6)
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.'
  const group = parts.find((part) => part.type === 'group')?.value ?? ','
  return { decimal, group }
}

export function formatLocalizedNumber(
  value: number,
  locale: string,
  options?: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(locale, options).format(value)
}

export function parseLocalizedNumber(input: string, locale: string): number | null {
  if (!input?.trim()) return null

  const { decimal, group } = getNumberSeparators(locale)
  let normalized = input
    .trim()
    .replace(/\u2212/g, '-')
    .replace(/[\u00A0\u202F\s]/g, '')
    .replace(/(?!^)[+-]/g, '')

  if (group) {
    const groupRegex = new RegExp(escapeRegExp(group), 'g')
    normalized = normalized.replace(groupRegex, '')
  }

  if (decimal !== '.') {
    const decimalRegex = new RegExp(escapeRegExp(decimal), 'g')
    normalized = normalized.replace(decimalRegex, '.')
  }

  if (normalized.includes(',') && !normalized.includes('.')) {
    normalized = normalized.replace(',', '.')
  }

  normalized = normalized.replace(/[^0-9.+-]/g, '')

  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : null
}
