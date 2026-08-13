export interface LapSlice {
  lapNumber: number
  /** index of the first sample belonging to this lap */
  startRow: number
  /** exclusive upper bound; equals the next lap's startRow, or the row count if this is the last lap in the file */
  endRowExclusive: number
}

/** Groups consecutive samples that share the same Lap channel value. */
export function splitLaps(lapNumber: ArrayLike<number>): LapSlice[] {
  const laps: LapSlice[] = []
  if (lapNumber.length === 0) return laps

  let currentLap = lapNumber[0]
  let start = 0
  for (let i = 1; i < lapNumber.length; i++) {
    if (lapNumber[i] !== currentLap) {
      laps.push({ lapNumber: currentLap, startRow: start, endRowExclusive: i })
      currentLap = lapNumber[i]
      start = i
    }
  }
  laps.push({ lapNumber: currentLap, startRow: start, endRowExclusive: lapNumber.length })
  return laps
}

export interface LapAnalysis {
  lapNumber: number
  startRow: number
  endRowExclusive: number
  /** undefined when the file ends before this lap's finish crossing was recorded */
  lapTimeSeconds: number | undefined
  /**
   * A lap is only trustworthy as a full-distance lap if it is bounded by two
   * lap-number transitions in the data; the very first slice may start
   * mid-lap (recording began after the s/f line) and the very last slice may
   * end mid-lap (recording stopped before the next crossing).
   */
  isComplete: boolean
  deltaToBestSeconds: number | undefined
}

export function analyzeLaps(sessionTime: Float64Array, lapSlices: LapSlice[]): LapAnalysis[] {
  const rows = sessionTime.length

  const withTimes = lapSlices.map((lap, index) => {
    const hasFollowingSample = lap.endRowExclusive < rows
    const lapTimeSeconds = hasFollowingSample
      ? sessionTime[lap.endRowExclusive] - sessionTime[lap.startRow]
      : undefined
    const isComplete = index > 0 && lapTimeSeconds !== undefined
    return { ...lap, lapTimeSeconds, isComplete }
  })

  const bestLapTime = withTimes
    .filter((lap) => lap.isComplete)
    .reduce<number | undefined>((best, lap) => {
      const t = lap.lapTimeSeconds as number
      return best === undefined || t < best ? t : best
    }, undefined)

  return withTimes.map((lap) => ({
    ...lap,
    deltaToBestSeconds:
      lap.lapTimeSeconds !== undefined && bestLapTime !== undefined
        ? lap.lapTimeSeconds - bestLapTime
        : undefined,
  }))
}

/**
 * Splits a lap into `boundaries.length + 1` sectors by LapDistPct, using
 * linear interpolation between the two samples straddling each boundary to
 * estimate the crossing time.
 */
export function computeSectorTimes(
  sessionTime: Float64Array,
  lapDistPct: Float64Array,
  lap: LapSlice,
  boundaries: number[] = [1 / 3, 2 / 3],
): (number | undefined)[] {
  const crossingTimes: number[] = [sessionTime[lap.startRow]]

  for (const boundary of boundaries) {
    let crossingRow = -1
    for (let i = lap.startRow; i < lap.endRowExclusive; i++) {
      if (lapDistPct[i] >= boundary) {
        crossingRow = i
        break
      }
    }
    if (crossingRow <= lap.startRow) {
      crossingTimes.push(sessionTime[lap.startRow])
      continue
    }
    const prevRow = crossingRow - 1
    const prevPct = lapDistPct[prevRow]
    const nextPct = lapDistPct[crossingRow]
    const span = nextPct - prevPct
    const frac = span > 0 ? (boundary - prevPct) / span : 0
    const t = sessionTime[prevRow] + frac * (sessionTime[crossingRow] - sessionTime[prevRow])
    crossingTimes.push(t)
  }

  if (lap.endRowExclusive < sessionTime.length) {
    crossingTimes.push(sessionTime[lap.endRowExclusive])
  } else {
    crossingTimes.push(NaN)
  }

  const sectorTimes: (number | undefined)[] = []
  for (let i = 1; i < crossingTimes.length; i++) {
    const dt = crossingTimes[i] - crossingTimes[i - 1]
    sectorTimes.push(Number.isFinite(dt) ? dt : undefined)
  }
  return sectorTimes
}
