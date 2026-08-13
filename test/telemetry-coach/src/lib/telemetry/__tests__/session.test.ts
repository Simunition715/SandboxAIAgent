import { describe, expect, it } from 'vitest'
import { parseIbt } from '../../ibt/parser'
import { buildFixtureIbt } from '../../ibt/__tests__/fixtures'
import { IbtVarType } from '../../ibt/types'
import { buildTelemetrySession } from '../session'

const YAML = `
WeekendInfo:
  TrackDisplayName: Test Speedway
DriverInfo:
  DriverCarIdx: 0
  Drivers:
  - CarIdx: 0
    UserName: Test Driver
SessionInfo:
  Sessions:
  - SessionType: Race
`

function fullChannels() {
  return [
    { name: 'SessionTime', type: IbtVarType.Double, values: [0, 1, 2, 3] },
    { name: 'Lap', type: IbtVarType.Int, values: [0, 0, 1, 1] },
    { name: 'LapDistPct', type: IbtVarType.Float, values: [0, 0.5, 0, 0.5] },
    { name: 'Speed', type: IbtVarType.Float, values: [10, 20, 30, 40] },
    { name: 'RPM', type: IbtVarType.Float, values: [1000, 2000, 3000, 4000] },
    { name: 'Throttle', type: IbtVarType.Float, values: [0, 0.5, 1, 0.8] },
    { name: 'Brake', type: IbtVarType.Float, values: [0, 0, 0, 0.2] },
  ]
}

describe('buildTelemetrySession', () => {
  it('converts units: m/s -> km/h, 0..1 -> percent', () => {
    const parsed = parseIbt(buildFixtureIbt(fullChannels(), YAML))
    const session = buildTelemetrySession(parsed)

    const speedKph = Array.from(session.channels.speedKph)
    const throttlePct = Array.from(session.channels.throttlePct)
    const brakePct = Array.from(session.channels.brakePct)
    ;[36, 72, 108, 144].forEach((expected, i) => expect(speedKph[i]).toBeCloseTo(expected, 4))
    ;[0, 50, 100, 80].forEach((expected, i) => expect(throttlePct[i]).toBeCloseTo(expected, 4))
    ;[0, 0, 0, 20].forEach((expected, i) => expect(brakePct[i]).toBeCloseTo(expected, 4))
  })

  it('extracts session summary from the yaml block', () => {
    const parsed = parseIbt(buildFixtureIbt(fullChannels(), YAML))
    const session = buildTelemetrySession(parsed)

    expect(session.summary.trackDisplayName).toBe('Test Speedway')
    expect(session.summary.driverName).toBe('Test Driver')
  })

  it('produces lap rows with sector times', () => {
    const parsed = parseIbt(buildFixtureIbt(fullChannels(), YAML))
    const session = buildTelemetrySession(parsed)

    expect(session.laps.length).toBe(2)
    expect(session.laps[0].sectorTimes.length).toBe(3)
  })

  it('sets steeringDeg to null when SteeringWheelAngle is absent', () => {
    const parsed = parseIbt(buildFixtureIbt(fullChannels(), YAML))
    const session = buildTelemetrySession(parsed)
    expect(session.channels.steeringDeg).toBeNull()
  })

  it('throws a descriptive error when required channels are missing', () => {
    const channels = fullChannels().filter((c) => c.name !== 'RPM')
    const parsed = parseIbt(buildFixtureIbt(channels, YAML))
    expect(() => buildTelemetrySession(parsed)).toThrow(/RPM/)
  })
})
