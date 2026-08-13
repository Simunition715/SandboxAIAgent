import { useMemo, useState } from 'react'
import { parseIbt } from './lib/ibt/parser'
import { buildTelemetrySession, type TelemetrySession } from './lib/telemetry/session'
import { FileDropZone } from './components/FileDropZone'
import { LapTable } from './components/LapTable'
import { LineChart, type ChartSeries } from './components/LineChart'
import './App.css'

const LAP_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)']
const MAX_SELECTED_LAPS = LAP_COLORS.length

type LoadState = { status: 'idle' } | { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; session: TelemetrySession; fileName: string }

function buildSeries(
  session: TelemetrySession,
  selectedLapNumbers: number[],
  colorFor: (lap: number) => string | undefined,
  channel: Float64Array,
): ChartSeries[] {
  return selectedLapNumbers
    .map((lapNumber) => {
      const lap = session.laps.find((l) => l.lapNumber === lapNumber)
      const color = colorFor(lapNumber)
      if (!lap || !color) return null
      const points: [number, number][] = []
      for (let row = lap.startRow; row < lap.endRowExclusive; row++) {
        points.push([session.channels.lapDistPct[row] * 100, channel[row]])
      }
      return { id: String(lapNumber), label: `Lap ${lapNumber}`, color, points }
    })
    .filter((s): s is ChartSeries => s !== null)
}

function App() {
  const [state, setState] = useState<LoadState>({ status: 'idle' })
  const [selectedLapNumbers, setSelectedLapNumbers] = useState<number[]>([])

  async function handleFile(file: File) {
    setState({ status: 'loading' })
    try {
      const buffer = await file.arrayBuffer()
      const parsed = parseIbt(buffer)
      const session = buildTelemetrySession(parsed)
      const bestLap = session.laps.find((l) => l.deltaToBestSeconds !== undefined && Math.abs(l.deltaToBestSeconds) < 0.0005)
      setSelectedLapNumbers(bestLap ? [bestLap.lapNumber] : [])
      setState({ status: 'ready', session, fileName: file.name })
    } catch (err) {
      setState({ status: 'error', message: err instanceof Error ? err.message : 'Failed to parse this file.' })
    }
  }

  function toggleLap(lapNumber: number) {
    setSelectedLapNumbers((prev) => {
      if (prev.includes(lapNumber)) return prev.filter((n) => n !== lapNumber)
      if (prev.length >= MAX_SELECTED_LAPS) return prev
      return [...prev, lapNumber]
    })
  }

  const colorFor = useMemo(() => {
    const map = new Map(selectedLapNumbers.map((lapNumber, i) => [lapNumber, LAP_COLORS[i]]))
    return (lapNumber: number) => map.get(lapNumber)
  }, [selectedLapNumbers])

  const session = state.status === 'ready' ? state.session : null

  const speedSeries = useMemo(
    () => (session ? buildSeries(session, selectedLapNumbers, colorFor, session.channels.speedKph) : []),
    [session, selectedLapNumbers, colorFor],
  )
  const throttleSeries = useMemo(
    () => (session ? buildSeries(session, selectedLapNumbers, colorFor, session.channels.throttlePct) : []),
    [session, selectedLapNumbers, colorFor],
  )
  const brakeSeries = useMemo(
    () => (session ? buildSeries(session, selectedLapNumbers, colorFor, session.channels.brakePct) : []),
    [session, selectedLapNumbers, colorFor],
  )
  const steeringSeries = useMemo(
    () =>
      session?.channels.steeringDeg
        ? buildSeries(session, selectedLapNumbers, colorFor, session.channels.steeringDeg)
        : [],
    [session, selectedLapNumbers, colorFor],
  )

  return (
    <section id="dashboard">
      <header className="dashboard-header">
        <h1>Telemetry Coach</h1>
        <p>Load an iRacing .ibt telemetry file to analyze lap times, sectors, and driver inputs.</p>
      </header>

      {state.status !== 'ready' && (
        <FileDropZone onFile={handleFile} disabled={state.status === 'loading'} />
      )}

      {state.status === 'loading' && <p className="dashboard-status">Parsing telemetry file…</p>}

      {state.status === 'error' && (
        <div className="dashboard-error" role="alert">
          {state.message}
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <div className="session-bar">
            <div className="session-bar__info">
              <strong>{state.session.summary.trackDisplayName ?? 'Unknown track'}</strong>
              {state.session.summary.trackConfigName ? ` — ${state.session.summary.trackConfigName}` : ''}
              <span className="session-bar__sep">·</span>
              {state.session.summary.driverName ?? 'Unknown driver'}
              <span className="session-bar__sep">·</span>
              {state.session.summary.sessionType ?? 'Unknown session'}
              <span className="session-bar__sep">·</span>
              {state.session.laps.length} laps
            </div>
            <button type="button" className="session-bar__reset" onClick={() => setState({ status: 'idle' })}>
              Load another file
            </button>
          </div>

          <LapTable
            laps={state.session.laps}
            selectedLapNumbers={selectedLapNumbers}
            colorFor={colorFor}
            onToggle={toggleLap}
            maxSelected={MAX_SELECTED_LAPS}
          />

          {selectedLapNumbers.length === 0 ? (
            <p className="dashboard-status">Select up to {MAX_SELECTED_LAPS} laps above to compare telemetry.</p>
          ) : (
            <div className="chart-grid">
              <div className="chart-card">
                <h2>Speed</h2>
                <LineChart
                  series={speedSeries}
                  xDomain={[0, 100]}
                  yLabel="km/h"
                  xTickFormat={(v) => `${v.toFixed(0)}%`}
                  yTickFormat={(v) => v.toFixed(0)}
                />
              </div>
              <div className="chart-card">
                <h2>Throttle</h2>
                <LineChart
                  series={throttleSeries}
                  xDomain={[0, 100]}
                  yDomain={[0, 100]}
                  yLabel="%"
                  xTickFormat={(v) => `${v.toFixed(0)}%`}
                  yTickFormat={(v) => v.toFixed(0)}
                />
              </div>
              <div className="chart-card">
                <h2>Brake</h2>
                <LineChart
                  series={brakeSeries}
                  xDomain={[0, 100]}
                  yDomain={[0, 100]}
                  yLabel="%"
                  xTickFormat={(v) => `${v.toFixed(0)}%`}
                  yTickFormat={(v) => v.toFixed(0)}
                />
              </div>
              {steeringSeries.length > 0 && (
                <div className="chart-card">
                  <h2>Steering</h2>
                  <LineChart
                    series={steeringSeries}
                    xDomain={[0, 100]}
                    yLabel="deg"
                    xTickFormat={(v) => `${v.toFixed(0)}%`}
                    yTickFormat={(v) => v.toFixed(0)}
                  />
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

export default App
