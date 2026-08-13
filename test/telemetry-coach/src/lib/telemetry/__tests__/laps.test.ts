import { describe, expect, it } from 'vitest'
import { analyzeLaps, computeSectorTimes, splitLaps } from '../laps'

describe('splitLaps', () => {
  it('groups consecutive samples sharing the same lap number', () => {
    const lapNumber = [0, 0, 0, 1, 1, 1, 1, 2, 2]
    const laps = splitLaps(lapNumber)
    expect(laps).toEqual([
      { lapNumber: 0, startRow: 0, endRowExclusive: 3 },
      { lapNumber: 1, startRow: 3, endRowExclusive: 7 },
      { lapNumber: 2, startRow: 7, endRowExclusive: 9 },
    ])
  })

  it('returns an empty array for empty input', () => {
    expect(splitLaps([])).toEqual([])
  })

  it('returns a single lap when the lap number never changes', () => {
    expect(splitLaps([3, 3, 3])).toEqual([{ lapNumber: 3, startRow: 0, endRowExclusive: 3 }])
  })
})

describe('analyzeLaps', () => {
  it('computes lap times from session time deltas at lap boundaries', () => {
    // lap 0: rows 0-2 (mid-lap start, not trustworthy), lap 1: rows 3-6, lap 2: rows 7-8 (no finish recorded)
    const sessionTime = new Float64Array([0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 4.5])
    const lapNumber = [0, 0, 0, 1, 1, 1, 1, 2, 2]
    const laps = splitLaps(lapNumber)

    const analysis = analyzeLaps(sessionTime, laps)

    expect(analysis[0].isComplete).toBe(false) // first lap: mid-lap start
    expect(analysis[0].lapTimeSeconds).toBeCloseTo(1.5, 10)

    expect(analysis[1].isComplete).toBe(true)
    expect(analysis[1].lapTimeSeconds).toBeCloseTo(2.5, 10) // 4.0 - 1.5

    expect(analysis[2].isComplete).toBe(false) // last lap: no finish sample
    expect(analysis[2].lapTimeSeconds).toBeUndefined()
  })

  it('flags the fastest complete lap with a zero delta and others as positive deltas', () => {
    const sessionTime = new Float64Array([0, 1, 2, 3, 3.8, 4, 5, 6])
    const lapNumber = [0, 0, 1, 1, 1, 2, 2, 2]
    const laps = splitLaps(lapNumber)

    const analysis = analyzeLaps(sessionTime, laps)
    const complete = analysis.filter((l) => l.isComplete)

    expect(complete.length).toBe(1)
    expect(complete[0].deltaToBestSeconds).toBeCloseTo(0, 10)
  })

  it('leaves deltas undefined when there are no complete laps', () => {
    const sessionTime = new Float64Array([0, 1, 2])
    const lapNumber = [0, 0, 0]
    const laps = splitLaps(lapNumber)

    const analysis = analyzeLaps(sessionTime, laps)
    expect(analysis[0].deltaToBestSeconds).toBeUndefined()
  })
})

describe('computeSectorTimes', () => {
  it('splits a lap into three sectors using linear interpolation at boundaries', () => {
    // Lap goes from row 0 (t=0, pct=0) to row 10 (t=10, pct=0 of next lap), pct increases linearly
    const rows = 11
    const sessionTime = new Float64Array(rows)
    const lapDistPct = new Float64Array(rows)
    for (let i = 0; i < rows; i++) {
      sessionTime[i] = i
      lapDistPct[i] = i / 10 // 0, 0.1, ..., 1.0
    }
    const lap = { lapNumber: 0, startRow: 0, endRowExclusive: 10 }

    const sectors = computeSectorTimes(sessionTime, lapDistPct, lap, [1 / 3, 2 / 3])

    expect(sectors.length).toBe(3)
    expect(sectors[0]).toBeCloseTo(10 / 3, 5)
    expect(sectors[1]).toBeCloseTo(10 / 3, 5)
    expect(sectors[2]).toBeCloseTo(10 / 3, 5)
    const total = sectors.reduce((a, b) => (a ?? 0) + (b ?? 0), 0)
    expect(total).toBeCloseTo(10, 5)
  })

  it('returns undefined sectors for a lap with no recorded finish sample', () => {
    const sessionTime = new Float64Array([0, 1, 2])
    const lapDistPct = new Float64Array([0, 0.5, 0.9])
    const lap = { lapNumber: 0, startRow: 0, endRowExclusive: 3 }

    const sectors = computeSectorTimes(sessionTime, lapDistPct, lap, [1 / 3, 2 / 3])
    expect(sectors[sectors.length - 1]).toBeUndefined()
  })
})
