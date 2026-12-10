import { formatLocalizedNumber, getNumberSeparators, parseLocalizedNumber } from './numberLocale'

type FormatNumericValueOptions = {
  useGrouping?: boolean
  minFractionDigits?: number
  maxFractionDigits?: number
}

type SanitizeNumericInputOptions = {
  decimalSeparator: string
  maxFractionDigits?: number
}

export function toSafeNumber(value: number | string | null | undefined, fallback = 0): number {
  if (typeof value === 'number' && !Number.isNaN(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && !Number.isNaN(Number(value))) {
    return Number(value)
  }

  return fallback
}

export function parseNumericValueProp(
  value: number | string | null | undefined,
  locale: string,
  maxFractionDigits = 0,
): number | null {
  if (value === null || value === undefined || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value !== 'string') return null

  const { decimal } = getNumberSeparators(locale)
  const sanitized = sanitizeNumericInput(value, {
    decimalSeparator: decimal,
    maxFractionDigits,
  })

  if (
    sanitized === '' ||
    sanitized === '-' ||
    (maxFractionDigits > 0 && sanitized.endsWith(decimal))
  ) {
    return null
  }

  return parseLocalizedNumber(sanitized, locale)
}

export function sanitizeNumericInput(input: string, options: SanitizeNumericInputOptions): string {
  const { decimalSeparator, maxFractionDigits = 0 } = options
  const alternateDecimal = decimalSeparator === '.' ? ',' : '.'
  input = input.replace(/\u2212/g, '-')
  let sanitized = ''
  let hasDecimal = false
  let fractionDigits = 0

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]

    if (char >= '0' && char <= '9') {
      if (hasDecimal) {
        if (maxFractionDigits <= 0 || fractionDigits >= maxFractionDigits) {
          continue
        }

        fractionDigits += 1
      }

      sanitized += char
      continue
    }

    if (char === '-' && sanitized === '') {
      sanitized += char
      continue
    }

    if (char === decimalSeparator || char === alternateDecimal) {
      if (hasDecimal || maxFractionDigits <= 0) {
        continue
      }

      hasDecimal = true
      sanitized += decimalSeparator
    }
  }

  return sanitized
}

export function formatNumericValue(
  value: number,
  locale: string,
  options?: FormatNumericValueOptions,
): string {
  return formatLocalizedNumber(value, locale, {
    minimumFractionDigits: options?.minFractionDigits ?? 0,
    maximumFractionDigits: options?.maxFractionDigits ?? 0,
    useGrouping: options?.useGrouping ?? true,
  })
}

export function toEditingNumericString(
  value: number | string | null | undefined,
  locale: string,
  maxFractionDigits = 0,
): string {
  if (value === null || value === undefined || value === '') return ''

  const numeric = parseNumericValueProp(value, locale, maxFractionDigits)
  if (numeric === null) return ''

  if (maxFractionDigits <= 0) return String(Math.trunc(numeric))

  const { decimal } = getNumberSeparators(locale)
  return String(numeric).replace('.', decimal)
}

export function parseAndClampNumber(
  input: string,
  locale: string,
  min: number,
  max: number,
  maxFractionDigits = 0,
): number | null {
  const parsed = parseLocalizedNumber(input, locale)
  if (parsed === null) return null

  const clamped = Math.min(max, Math.max(min, parsed))
  if (maxFractionDigits <= 0) return Math.trunc(clamped)

  // Scaling by 10^20 can change an exact threshold (25.75 becomes 25.750000000000004).
  return Number(clamped.toFixed(maxFractionDigits))
}
