import type { LapRow } from '../lib/telemetry/session'
import { formatDelta, formatLapTime, formatSector } from '../lib/format'
import './LapTable.css'

interface LapTableProps {
  laps: LapRow[]
  selectedLapNumbers: number[]
  colorFor: (lapNumber: number) => string | undefined
  onToggle: (lapNumber: number) => void
  maxSelected: number
}

export function LapTable({ laps, selectedLapNumbers, colorFor, onToggle, maxSelected }: LapTableProps) {
  const selectedSet = new Set(selectedLapNumbers)

  return (
    <div className="lap-table-wrap">
      <table className="lap-table">
        <thead>
          <tr>
            <th scope="col" className="lap-table__select-col">
              Compare
            </th>
            <th scope="col">Lap</th>
            <th scope="col">Time</th>
            <th scope="col">Delta</th>
            <th scope="col">Sector 1</th>
            <th scope="col">Sector 2</th>
            <th scope="col">Sector 3</th>
          </tr>
        </thead>
        <tbody>
          {laps.map((lap) => {
            const isSelected = selectedSet.has(lap.lapNumber)
            const isBest = lap.deltaToBestSeconds !== undefined && Math.abs(lap.deltaToBestSeconds) < 0.0005
            const selectDisabled = !isSelected && selectedLapNumbers.length >= maxSelected
            const color = colorFor(lap.lapNumber)
            return (
              <tr key={lap.lapNumber} className={isSelected ? 'lap-table__row--selected' : undefined}>
                <td>
                  <label className="lap-table__checkbox">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      disabled={selectDisabled}
                      onChange={() => onToggle(lap.lapNumber)}
                      aria-label={`Compare lap ${lap.lapNumber}`}
                    />
                    {isSelected && color && (
                      <span className="lap-table__swatch" style={{ background: color }} aria-hidden />
                    )}
                  </label>
                </td>
                <td className="lap-table__lap-num">
                  {lap.lapNumber}
                  {!lap.isComplete && <span className="lap-table__partial"> (partial)</span>}
                </td>
                <td className={`lap-table__mono${isBest ? ' lap-table__best' : ''}`}>
                  {formatLapTime(lap.lapTimeSeconds)}
                </td>
                <td className={`lap-table__mono${isBest ? ' lap-table__best' : ''}`}>
                  {formatDelta(lap.deltaToBestSeconds)}
                </td>
                {lap.sectorTimes.map((sector, i) => (
                  <td key={i} className="lap-table__mono">
                    {formatSector(sector)}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
