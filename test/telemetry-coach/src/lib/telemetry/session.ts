import type { ParsedIbt } from '../ibt/types'
import { parseSessionSummary, type SessionSummary } from '../ibt/sessionInfo'
import { analyzeLaps, computeSectorTimes, splitLaps, type LapAnalysis } from './laps'

export interface LapRow extends LapAnalysis {
  sectorTimes: (number | undefined)[]
}

export interface TelemetryChannels {
  sessionTime: Float64Array
  lapDistPct: Float64Array
  speedKph: Float64Array
  rpm: Float64Array
  throttlePct: Float64Array
  brakePct: Float64Array
  steeringDeg: Float64Array | null
}

export interface TelemetrySession {
  summary: SessionSummary
  tickRate: number
  numRows: number
  laps: LapRow[]
  channels: TelemetryChannels
}

const REQUIRED_CHANNELS = ['SessionTime', 'Lap', 'LapDistPct', 'Speed', 'RPM', 'Throttle', 'Brake']

export const SECTOR_BOUNDARIES = [1 / 3, 2 / 3]

export function buildTelemetrySession(parsed: ParsedIbt): TelemetrySession {
  const missing = REQUIRED_CHANNELS.filter((name) => !parsed.hasChannel(name))
  if (missing.length > 0) {
    throw new Error(
      `This .ibt file is missing required telemetry channels: ${missing.join(', ')}. ` +
        'It may not be a car-driving session recording.',
    )
  }

  const sessionTime = parsed.getChannel('SessionTime')
  const lapNumber = parsed.getChannel('Lap')
  const lapDistPct = parsed.getChannel('LapDistPct')
  const speed = parsed.getChannel('Speed')
  const rpm = parsed.getChannel('RPM')
  const throttle = parsed.getChannel('Throttle')
  const brake = parsed.getChannel('Brake')
  const steering = parsed.hasChannel('SteeringWheelAngle') ? parsed.getChannel('SteeringWheelAngle') : null

  const speedKph = speed.map((v) => v * 3.6)
  const throttlePct = throttle.map((v) => v * 100)
  const brakePct = brake.map((v) => v * 100)
  const steeringDeg = steering ? steering.map((v) => (v * 180) / Math.PI) : null

  const lapSlices = splitLaps(lapNumber)
  const analyzed = analyzeLaps(sessionTime, lapSlices)
  const laps: LapRow[] = analyzed.map((lap) => ({
    ...lap,
    sectorTimes: computeSectorTimes(sessionTime, lapDistPct, lap, SECTOR_BOUNDARIES),
  }))

  return {
    summary: parseSessionSummary(parsed.sessionInfoYaml),
    tickRate: parsed.header.tickRate,
    numRows: parsed.numRows,
    laps,
    channels: { sessionTime, lapDistPct, speedKph, rpm, throttlePct, brakePct, steeringDeg },
  }
}

export type { SessionSummary }
