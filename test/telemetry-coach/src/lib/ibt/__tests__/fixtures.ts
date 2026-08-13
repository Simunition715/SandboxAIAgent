import { IbtVarType } from '../types'

export interface FixtureChannel {
  name: string
  type: IbtVarType
  desc?: string
  unit?: string
  values: number[]
}

const IRSDK_MAX_BUFS = 4
const IRSDK_MAX_STRING = 32
const IRSDK_MAX_DESC = 64
const HEADER_SIZE = 4 * 10 + 4 * 2 + IRSDK_MAX_BUFS * 16
const VAR_HEADER_SIZE = 4 * 4 + IRSDK_MAX_STRING + IRSDK_MAX_DESC + IRSDK_MAX_STRING

const TYPE_SIZE: Record<IbtVarType, number> = {
  [IbtVarType.Char]: 1,
  [IbtVarType.Bool]: 1,
  [IbtVarType.Int]: 4,
  [IbtVarType.BitField]: 4,
  [IbtVarType.Float]: 4,
  [IbtVarType.Double]: 8,
}

function writeCString(bytes: Uint8Array, offset: number, maxLen: number, value: string) {
  const encoded = new TextEncoder().encode(value).subarray(0, maxLen)
  bytes.set(encoded, offset)
}

/** Builds a byte-accurate synthetic .ibt file for testing the parser against a known layout. */
export function buildFixtureIbt(channels: FixtureChannel[], sessionInfoYaml: string): ArrayBuffer {
  const numRows = channels[0]?.values.length ?? 0
  for (const ch of channels) {
    if (ch.values.length !== numRows) {
      throw new Error('All fixture channels must have the same row count')
    }
  }

  let rowOffset = 0
  const layout = channels.map((ch) => {
    const offset = rowOffset
    rowOffset += TYPE_SIZE[ch.type]
    return { ...ch, offset }
  })
  const bufLen = rowOffset

  const varHeaderOffset = HEADER_SIZE
  const varHeadersEnd = varHeaderOffset + layout.length * VAR_HEADER_SIZE
  const sessionInfoOffset = varHeadersEnd
  const sessionInfoBytes = new TextEncoder().encode(sessionInfoYaml)
  const sessionInfoLen = sessionInfoBytes.length
  const dataStart = sessionInfoOffset + sessionInfoLen
  const totalSize = dataStart + bufLen * numRows

  const buffer = new ArrayBuffer(totalSize)
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  view.setInt32(0, 2, true) // ver
  view.setInt32(4, 0, true) // status
  view.setInt32(8, 60, true) // tickRate
  view.setInt32(12, 1, true) // sessionInfoUpdate
  view.setInt32(16, sessionInfoLen, true)
  view.setInt32(20, sessionInfoOffset, true)
  view.setInt32(24, layout.length, true) // numVars
  view.setInt32(28, varHeaderOffset, true)
  view.setInt32(32, 1, true) // numBuf
  view.setInt32(36, bufLen, true)
  // varBuf[0]
  view.setInt32(48, numRows, true) // tickCount
  view.setInt32(52, dataStart, true) // bufOffset

  layout.forEach((ch, i) => {
    const base = varHeaderOffset + i * VAR_HEADER_SIZE
    view.setInt32(base, ch.type, true)
    view.setInt32(base + 4, ch.offset, true)
    view.setInt32(base + 8, 1, true) // count
    writeCString(bytes, base + 16, IRSDK_MAX_STRING, ch.name)
    writeCString(bytes, base + 16 + IRSDK_MAX_STRING, IRSDK_MAX_DESC, ch.desc ?? '')
    writeCString(bytes, base + 16 + IRSDK_MAX_STRING + IRSDK_MAX_DESC, IRSDK_MAX_STRING, ch.unit ?? '')
  })

  bytes.set(sessionInfoBytes, sessionInfoOffset)

  for (let row = 0; row < numRows; row++) {
    const rowStart = dataStart + row * bufLen
    for (const ch of layout) {
      const byteOffset = rowStart + ch.offset
      const value = ch.values[row]
      switch (ch.type) {
        case IbtVarType.Char:
          view.setInt8(byteOffset, value)
          break
        case IbtVarType.Bool:
          view.setUint8(byteOffset, value)
          break
        case IbtVarType.Int:
          view.setInt32(byteOffset, value, true)
          break
        case IbtVarType.BitField:
          view.setUint32(byteOffset, value, true)
          break
        case IbtVarType.Float:
          view.setFloat32(byteOffset, value, true)
          break
        case IbtVarType.Double:
          view.setFloat64(byteOffset, value, true)
          break
      }
    }
  }

  return buffer
}
