// Adapted from pck-access-hub; preserves localized editing and press-and-hold stepping.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { getNumberSeparators } from '../numberLocale'
import {
  formatNumericValue,
  parseNumericValueProp,
  parseAndClampNumber,
  sanitizeNumericInput,
  toEditingNumericString,
} from '../numberInputUtils'

type NumberBaseProps = {
  id?: string
  value?: number | string | null
  locale: string
  placeholder?: string
  disabled?: boolean
  isInvalid?: boolean
  ariaDescribedBy?: string
  className?: string
  min?: number
  max?: number
  step?: number
  useGrouping?: boolean
  minFractionDigits?: number
  maxFractionDigits?: number
  showStepper?: boolean
  allowNull?: boolean
  onChange: (value: number | null) => void
  onBlur?: () => void
}

export function NumberBase({
  id,
  value,
  locale,
  placeholder,
  disabled = false,
  isInvalid = false,
  ariaDescribedBy,
  className = '',
  min = -99999999,
  max = 99999999,
  step = 1,
  useGrouping = true,
  minFractionDigits = 0,
  maxFractionDigits = 0,
  showStepper = false,
  allowNull = false,
  onChange,
  onBlur,
}: NumberBaseProps) {
  const { t } = useTranslation()
  const { decimal } = getNumberSeparators(locale)
  const [internalValue, setInternalValue] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const currentValue = useRef(value)
  const repeatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activePointer = useRef<number | null>(null)

  useLayoutEffect(() => {
    currentValue.current = value
  }, [value])

  const stepOnce = useCallback(
    (direction: number) => {
      if (disabled) return false
      const current = parseNumericValueProp(currentValue.current, locale, maxFractionDigits) ?? 0
      const next = parseAndClampNumber(
        toEditingNumericString(current + direction * step, locale, maxFractionDigits),
        locale,
        min,
        max,
        maxFractionDigits,
      )
      if (next === null || next === current) return false
      currentValue.current = next
      setInternalValue(
        formatNumericValue(next, locale, { useGrouping, minFractionDigits, maxFractionDigits }),
      )
      onChange(next)
      return true
    },
    [disabled, locale, max, maxFractionDigits, min, minFractionDigits, onChange, step, useGrouping],
  )

  const latestStep = useRef(stepOnce)
  useLayoutEffect(() => {
    latestStep.current = stepOnce
  }, [stepOnce])

  const stopStepping = useCallback(() => {
    if (repeatTimer.current !== null) clearTimeout(repeatTimer.current)
    repeatTimer.current = null
    activePointer.current = null
  }, [])

  useEffect(() => {
    if (disabled || !showStepper) {
      stopStepping()
      return
    }
    window.addEventListener('blur', stopStepping)
    document.addEventListener('visibilitychange', stopStepping)
    return () => {
      stopStepping()
      window.removeEventListener('blur', stopStepping)
      document.removeEventListener('visibilitychange', stopStepping)
    }
  }, [disabled, showStepper, stopStepping])

  const startStepping = (event: PointerEvent<HTMLButtonElement>, direction: number) => {
    if (disabled || event.button !== 0 || activePointer.current !== null) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    activePointer.current = event.pointerId
    if (!latestStep.current(direction)) {
      stopStepping()
      return
    }
    let delay = 300
    const repeat = () => {
      if (activePointer.current === null || !latestStep.current(direction)) {
        stopStepping()
        return
      }
      repeatTimer.current = setTimeout(repeat, delay)
      delay = Math.max(100, delay - 40)
    }
    repeatTimer.current = setTimeout(repeat, 400)
  }

  useEffect(() => {
    if (isEditing) return

    if (value === null || value === undefined || value === '') {
      setInternalValue('')
      return
    }

    const numeric = parseNumericValueProp(value, locale, maxFractionDigits) ?? 0
    setInternalValue(
      formatNumericValue(numeric, locale, {
        useGrouping,
        minFractionDigits,
        maxFractionDigits,
      }),
    )
  }, [value, isEditing, locale, useGrouping, minFractionDigits, maxFractionDigits])

  const commitValue = (rawValue: string) => {
    const parsed = parseAndClampNumber(rawValue, locale, min, max, maxFractionDigits)
    if (parsed === null) {
      if (allowNull) {
        setInternalValue('')
        onChange(null)
        return
      }

      const fallback = maxFractionDigits <= 0 ? 0 : 0
      setInternalValue(
        formatNumericValue(fallback, locale, {
          useGrouping,
          minFractionDigits,
          maxFractionDigits,
        }),
      )
      onChange(fallback)
      return
    }

    setInternalValue(
      formatNumericValue(parsed, locale, {
        useGrouping,
        minFractionDigits,
        maxFractionDigits,
      }),
    )
    onChange(parsed)
  }

  return (
    <div className="number-field">
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={internalValue}
        placeholder={placeholder}
        disabled={disabled}
        aria-invalid={isInvalid || undefined}
        aria-describedby={ariaDescribedBy}
        onFocus={() => {
          setIsEditing(true)
          setInternalValue(toEditingNumericString(value, locale, maxFractionDigits))
        }}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          )
            return
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            stepOnce(event.key === 'ArrowUp' ? 1 : -1)
          }
        }}
        onChange={(e) => {
          const cleaned = sanitizeNumericInput(e.target.value, {
            decimalSeparator: decimal,
            maxFractionDigits,
          })

          setInternalValue(cleaned)

          if (
            cleaned === '' ||
            cleaned === '-' ||
            (maxFractionDigits > 0 && cleaned.endsWith(decimal))
          ) {
            onChange(allowNull ? null : 0)
            return
          }

          const parsed = parseAndClampNumber(cleaned, locale, min, max, maxFractionDigits)
          onChange(parsed)
        }}
        onBlur={() => {
          setIsEditing(false)
          commitValue(internalValue)
          onBlur?.()
        }}
        className={clsx(
          'input-base',
          showStepper && 'number-input-has-stepper',
          disabled && 'input-disabled',
          isInvalid && 'input-error',
          className,
        )}
      />

      {showStepper && (
        <div className="number-field-stepper">
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onPointerDown={(event) => startStepping(event, 1)}
            aria-label={t('increase')}
            onPointerUp={stopStepping}
            onPointerCancel={stopStepping}
            onLostPointerCapture={stopStepping}
            onClick={(event) => {
              if (event.detail === 0) stepOnce(1)
            }}
            className="number-step-button"
          >
            <ChevronUp size={14} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onPointerDown={(event) => startStepping(event, -1)}
            aria-label={t('decrease')}
            onPointerUp={stopStepping}
            onPointerCancel={stopStepping}
            onLostPointerCapture={stopStepping}
            onClick={(event) => {
              if (event.detail === 0) stepOnce(-1)
            }}
            className="number-step-button"
          >
            <ChevronDown size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
