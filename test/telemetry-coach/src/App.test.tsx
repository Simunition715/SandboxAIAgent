// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import App from './App'
import { buildFixtureIbt } from './lib/ibt/__tests__/fixtures'
import { IbtVarType } from './lib/ibt/types'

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
  - SessionType: Practice
`

function sampleFile(): File {
  const samplesPerLap = 20
  const laps = 3
  const sessionTime: number[] = []
  const lapNumber: number[] = []
  const lapDistPct: number[] = []
  const speed: number[] = []
  const rpm: number[] = []
  const throttle: number[] = []
  const brake: number[] = []

  let t = 0
  for (let lap = 0; lap < laps; lap++) {
    const lapTime = 10 + lap // later laps deliberately slower so lap 0 is best
    for (let i = 0; i < samplesPerLap; i++) {
      const pct = i / samplesPerLap
      sessionTime.push(t)
      lapNumber.push(lap)
      lapDistPct.push(pct)
      speed.push(30 + 10 * Math.sin(pct * Math.PI))
      rpm.push(3000)
      throttle.push(0.8)
      brake.push(pct > 0.9 ? 0.5 : 0)
      t += lapTime / samplesPerLap
    }
  }

  const buffer = buildFixtureIbt(
    [
      { name: 'SessionTime', type: IbtVarType.Double, values: sessionTime },
      { name: 'Lap', type: IbtVarType.Int, values: lapNumber },
      { name: 'LapDistPct', type: IbtVarType.Float, values: lapDistPct },
      { name: 'Speed', type: IbtVarType.Float, values: speed },
      { name: 'RPM', type: IbtVarType.Float, values: rpm },
      { name: 'Throttle', type: IbtVarType.Float, values: throttle },
      { name: 'Brake', type: IbtVarType.Float, values: brake },
    ],
    YAML,
  )
  return new File([buffer], 'session.ibt')
}

afterEach(() => cleanup())

describe('App', () => {
  it('shows the drop zone before a file is loaded', () => {
    render(<App />)
    expect(screen.getByText(/Drop a \.ibt telemetry file/)).toBeInTheDocument()
  })

  it('parses an uploaded .ibt file and renders the lap table and session summary', async () => {
    render(<App />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [sampleFile()] } })

    await waitFor(() => expect(screen.getByText('Test Speedway')).toBeInTheDocument())
    expect(screen.getByText(/Test Driver/)).toBeInTheDocument()
    expect(document.querySelector('.session-bar__info')?.textContent).toContain('3 laps')

    // lap 0 is a partial (mid-recording-start) lap, so lap 1 — the fastest
    // *complete* lap in the fixture — should be the one pre-selected
    const checkboxes = screen.getAllByRole('checkbox') as HTMLInputElement[]
    expect(checkboxes[0].checked).toBe(false)
    expect(checkboxes[1].checked).toBe(true)
  })

  it('renders telemetry charts once a lap is selected', async () => {
    render(<App />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [sampleFile()] } })
    await waitFor(() => expect(screen.getAllByText('Speed').length).toBeGreaterThan(0))
    expect(screen.getAllByText('Throttle').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Brake').length).toBeGreaterThan(0)
    expect(document.querySelectorAll('.line-chart__svg').length).toBeGreaterThan(0)
  })

  it('allows selecting a second lap to compare and shows two series in the chart', async () => {
    render(<App />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [sampleFile()] } })
    await waitFor(() => expect(screen.getAllByText('Speed').length).toBeGreaterThan(0))

    const table = screen.getByRole('table')
    const checkboxes = within(table).getAllByRole('checkbox') as HTMLInputElement[]
    fireEvent.click(checkboxes[0])

    await waitFor(() => {
      const paths = document.querySelectorAll('.chart-card path')
      expect(paths.length).toBeGreaterThanOrEqual(2)
    })
  })

  it('shows an error message for a file missing required channels', async () => {
    const buffer = buildFixtureIbt(
      [{ name: 'SessionTime', type: IbtVarType.Double, values: [0, 1] }],
      YAML,
    )
    const badFile = new File([buffer], 'bad.ibt')

    render(<App />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [badFile] } })

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.getByRole('alert').textContent).toMatch(/missing required telemetry channels/)
  })
})
