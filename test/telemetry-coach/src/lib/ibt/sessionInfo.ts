export interface SessionSummary {
  trackDisplayName?: string
  trackConfigName?: string
  sessionType?: string
  driverName?: string
}

function extractScalar(yaml: string, key: string): string | undefined {
  const match = yaml.match(new RegExp(`^[ \\t]*(?:- )?${key}:[ \\t]*(.+)$`, 'm'))
  if (!match) return undefined
  return match[1].trim().replace(/^"(.*)"$/, '$1')
}

/**
 * The full session info block is nested YAML (WeekendInfo, DriverInfo, ...).
 * A handful of scalar fields is all the dashboard needs, so a small
 * regex-based extractor avoids pulling in a full YAML parser dependency.
 */
export function parseSessionSummary(yaml: string): SessionSummary {
  const driverCarIdxMatch = yaml.match(/^[ \t]*DriverCarIdx:[ \t]*(\d+)/m)
  let driverName: string | undefined
  if (driverCarIdxMatch) {
    const idx = driverCarIdxMatch[1]
    const driverBlockMatch = yaml.match(
      new RegExp(`- CarIdx: ${idx}\\n(?:[ \\t]+.+\\n)*`),
    )
    if (driverBlockMatch) {
      driverName = extractScalar(driverBlockMatch[0], 'UserName')
    }
  }

  return {
    trackDisplayName: extractScalar(yaml, 'TrackDisplayName'),
    trackConfigName: extractScalar(yaml, 'TrackConfigName'),
    sessionType: extractScalar(yaml, 'SessionType'),
    driverName,
  }
}
