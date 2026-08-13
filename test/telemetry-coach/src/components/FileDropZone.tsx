import { useCallback, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import './FileDropZone.css'

interface FileDropZoneProps {
  onFile: (file: File) => void
  disabled?: boolean
}

export function FileDropZone({ onFile, disabled }: FileDropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [isDragOver, setIsDragOver] = useState(false)

  const handleFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0]
      if (file) onFile(file)
    },
    [onFile],
  )

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setIsDragOver(false)
    if (disabled) return
    handleFiles(e.dataTransfer.files)
  }

  function handleChange(e: ChangeEvent<HTMLInputElement>) {
    handleFiles(e.target.files)
    e.target.value = ''
  }

  return (
    <div
      className={`drop-zone${isDragOver ? ' drop-zone--active' : ''}${disabled ? ' drop-zone--disabled' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setIsDragOver(true)
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      onClick={() => !disabled && inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (!disabled && (e.key === 'Enter' || e.key === ' ')) inputRef.current?.click()
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".ibt"
        onChange={handleChange}
        disabled={disabled}
        className="drop-zone__input"
      />
      <p className="drop-zone__title">Drop a .ibt telemetry file here, or click to browse</p>
      <p className="drop-zone__hint">Recorded from iRacing via Options → Telemetry, parsed locally in your browser</p>
    </div>
  )
}
