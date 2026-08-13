import { describe, expect, it } from 'vitest'
import { parseIbt } from '../parser'
import { IbtVarType } from '../types'
import { buildFixtureIbt } from './fixtures'

const SAMPLE_YAML = `
WeekendInfo:
  TrackDisplayName: Test Speedway
  TrackConfigName: Oval
DriverInfo:
  DriverCarIdx: 0
  Drivers:
  - CarIdx: 0
    UserName: Test Driver
SessionInfo:
  Sessions:
  - SessionType: Race
`

function sampleChannels() {
  return [
    { name: 'SessionTime', type: IbtVarType.Double, values: [0, 0.1, 0.2, 0.3] },
    { name: 'Speed', type: IbtVarType.Float, values: [10, 20, 30, 40] },
    { name: 'RPM', type: IbtVarType.Float, values: [1000, 2000, 3000, 4000] },
    { name: 'Lap', type: IbtVarType.Int, values: [0, 0, 1, 1] },
    { name: 'LapDistPct', type: IbtVarType.Float, values: [0.5, 0.9, 0.1, 0.5] },
    { name: 'IsOnTrack', type: IbtVarType.Bool, values: [1, 1, 1, 1] },
  ]
}

describe('parseIbt', () => {
  it('parses header fields correctly', () => {
    const buffer = buildFixtureIbt(sampleChannels(), SAMPLE_YAML)
    const parsed = parseIbt(buffer)

    expect(parsed.header.tickRate).toBe(60)
    expect(parsed.header.numVars).toBe(6)
    expect(parsed.numRows).toBe(4)
  })

  it('parses variable headers with correct names and types', () => {
    const buffer = buildFixtureIbt(sampleChannels(), SAMPLE_YAML)
    const parsed = parseIbt(buffer)

    const names = parsed.varHeaders.map((v) => v.name)
    expect(names).toEqual(['SessionTime', 'Speed', 'RPM', 'Lap', 'LapDistPct', 'IsOnTrack'])
    expect(parsed.varHeaders.find((v) => v.name === 'Speed')?.type).toBe(IbtVarType.Float)
  })

  it('decodes double, float, int and bool channels with correct values', () => {
    const buffer = buildFixtureIbt(sampleChannels(), SAMPLE_YAML)
    const parsed = parseIbt(buffer)

    expect(Array.from(parsed.getChannel('SessionTime'))).toEqual([0, 0.1, 0.2, 0.3])
    expect(Array.from(parsed.getChannel('Speed'))).toEqual([10, 20, 30, 40])
    expect(Array.from(parsed.getChannel('Lap'))).toEqual([0, 0, 1, 1])
    expect(Array.from(parsed.getChannel('IsOnTrack'))).toEqual([1, 1, 1, 1])
  })

  it('exposes the raw session info YAML block', () => {
    const buffer = buildFixtureIbt(sampleChannels(), SAMPLE_YAML)
    const parsed = parseIbt(buffer)

    expect(parsed.sessionInfoYaml).toContain('Test Speedway')
  })

  it('reports channel presence via hasChannel', () => {
    const buffer = buildFixtureIbt(sampleChannels(), SAMPLE_YAML)
    const parsed = parseIbt(buffer)

    expect(parsed.hasChannel('Speed')).toBe(true)
    expect(parsed.hasChannel('DoesNotExist')).toBe(false)
  })

  it('throws for an unknown channel name', () => {
    const buffer = buildFixtureIbt(sampleChannels(), SAMPLE_YAML)
    const parsed = parseIbt(buffer)

    expect(() => parsed.getChannel('DoesNotExist')).toThrow(/not found/)
  })

  it('throws on a truncated / invalid file', () => {
    const tinyBuffer = new ArrayBuffer(8)
    expect(() => parseIbt(tinyBuffer)).toThrow(/too small/)
  })

  it('handles a file with zero telemetry rows', () => {
    const buffer = buildFixtureIbt(
      [{ name: 'Speed', type: IbtVarType.Float, values: [] }],
      SAMPLE_YAML,
    )
    const parsed = parseIbt(buffer)
    expect(parsed.numRows).toBe(0)
    expect(Array.from(parsed.getChannel('Speed'))).toEqual([])
  })
})
