export function duration(minutes: number) {
  const total = Math.max(0, Math.floor(minutes))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

export function localInput(instant: string) {
  const date = new Date(instant)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19)
}

export function formatDateTime(instant: string, _language?: string) {
  return new Date(instant).toLocaleString('nb-NO', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

export function formatTime(instant: string | number | Date) {
  return new Date(instant).toLocaleTimeString('nb-NO', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
}

export function formatDate(instant: string | number | Date) {
  return new Date(instant).toLocaleDateString('nb-NO', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}
