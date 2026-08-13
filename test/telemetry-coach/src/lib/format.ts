export function formatLapTime(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '—'
  const sign = seconds < 0 ? '-' : ''
  const abs = Math.abs(seconds)
  const minutes = Math.floor(abs / 60)
  const secs = abs - minutes * 60
  return `${sign}${minutes}:${secs.toFixed(3).padStart(6, '0')}`
}

export function formatDelta(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '—'
  if (Math.abs(seconds) < 0.0005) return '0.000'
  const sign = seconds > 0 ? '+' : ''
  return `${sign}${seconds.toFixed(3)}`
}

export function formatSector(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '—'
  return seconds.toFixed(3)
}
