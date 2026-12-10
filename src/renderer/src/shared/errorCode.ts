export function errorCode(reason: unknown) {
  return reason instanceof Error ? reason.message.split('Error: ').pop()! : 'requestFailed'
}
