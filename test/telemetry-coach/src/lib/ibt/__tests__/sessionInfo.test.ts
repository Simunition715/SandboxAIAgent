import { describe, expect, it } from 'vitest'
import { parseSessionSummary } from '../sessionInfo'

const SAMPLE_YAML = `
WeekendInfo:
  TrackDisplayName: Test Speedway
  TrackConfigName: Oval
DriverInfo:
  DriverCarIdx: 0
  Drivers:
  - CarIdx: 0
    UserName: Test Driver
    TeamName: Solo
  - CarIdx: 1
    UserName: Other Driver
SessionInfo:
  Sessions:
  - SessionType: Race
`

describe('parseSessionSummary', () => {
  it('extracts track and session scalars', () => {
    const summary = parseSessionSummary(SAMPLE_YAML)
    expect(summary.trackDisplayName).toBe('Test Speedway')
    expect(summary.trackConfigName).toBe('Oval')
    expect(summary.sessionType).toBe('Race')
  })

  it('resolves the driver name for DriverCarIdx', () => {
    const summary = parseSessionSummary(SAMPLE_YAML)
    expect(summary.driverName).toBe('Test Driver')
  })

  it('returns undefined fields for missing keys', () => {
    const summary = parseSessionSummary('WeekendInfo:\n  TrackDisplayName: Only Track\n')
    expect(summary.trackDisplayName).toBe('Only Track')
    expect(summary.sessionType).toBeUndefined()
    expect(summary.driverName).toBeUndefined()
  })
})
