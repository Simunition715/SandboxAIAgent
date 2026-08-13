import { IbtVarType } from './types'
import type { IbtHeader, IbtVarBuf, IbtVarHeader, ParsedIbt } from './types'

const IRSDK_MAX_BUFS = 4
const IRSDK_MAX_STRING = 32
const IRSDK_MAX_DESC = 64

const HEADER_SIZE = 4 * 10 + 4 * 2 + IRSDK_MAX_BUFS * 16 // = 112
const VAR_HEADER_SIZE = 4 * 4 + IRSDK_MAX_STRING + IRSDK_MAX_DESC + IRSDK_MAX_STRING // = 144

function readCString(bytes: Uint8Array, offset: number, maxLen: number): string {
  let end = offset
  const limit = offset + maxLen
  while (end < limit && bytes[end] !== 0) end++
  return new TextDecoder('utf-8').decode(bytes.subarray(offset, end)).trim()
}

function parseHeader(view: DataView): IbtHeader {
  const varBuf: IbtVarBuf[] = []
  for (let i = 0; i < IRSDK_MAX_BUFS; i++) {
    const base = 48 + i * 16
    varBuf.push({
      tickCount: view.getInt32(base, true),
      bufOffset: view.getInt32(base + 4, true),
    })
  }

  return {
    ver: view.getInt32(0, true),
    status: view.getInt32(4, true),
    tickRate: view.getInt32(8, true),
    sessionInfoUpdate: view.getInt32(12, true),
    sessionInfoLen: view.getInt32(16, true),
    sessionInfoOffset: view.getInt32(20, true),
    numVars: view.getInt32(24, true),
    varHeaderOffset: view.getInt32(28, true),
    numBuf: view.getInt32(32, true),
    bufLen: view.getInt32(36, true),
    varBuf,
  }
}

function parseVarHeaders(bytes: Uint8Array, view: DataView, header: IbtHeader): IbtVarHeader[] {
  const result: IbtVarHeader[] = []
  for (let i = 0; i < header.numVars; i++) {
    const base = header.varHeaderOffset + i * VAR_HEADER_SIZE
    const type = view.getInt32(base, true) as IbtVarType
    const offset = view.getInt32(base + 4, true)
    const count = view.getInt32(base + 8, true)
    const name = readCString(bytes, base + 16, IRSDK_MAX_STRING)
    const desc = readCString(bytes, base + 16 + IRSDK_MAX_STRING, IRSDK_MAX_DESC)
    const unit = readCString(bytes, base + 16 + IRSDK_MAX_STRING + IRSDK_MAX_DESC, IRSDK_MAX_STRING)
    result.push({ type, offset, count, name, desc, unit })
  }
  return result
}

function readScalar(view: DataView, byteOffset: number, type: IbtVarType): number {
  switch (type) {
    case IbtVarType.Char:
      return view.getInt8(byteOffset)
    case IbtVarType.Bool:
      return view.getUint8(byteOffset)
    case IbtVarType.Int:
      return view.getInt32(byteOffset, true)
    case IbtVarType.BitField:
      return view.getUint32(byteOffset, true)
    case IbtVarType.Float:
      return view.getFloat32(byteOffset, true)
    case IbtVarType.Double:
      return view.getFloat64(byteOffset, true)
    default:
      throw new Error(`Unknown ibt var type: ${type as number}`)
  }
}

export function parseIbt(buffer: ArrayBuffer): ParsedIbt {
  if (buffer.byteLength < HEADER_SIZE) {
    throw new Error('File is too small to be a valid .ibt telemetry file')
  }

  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)

  const header = parseHeader(view)
  if (header.numVars <= 0 || header.numVars > 100000) {
    throw new Error('Invalid .ibt file: implausible variable count')
  }

  const varHeaders = parseVarHeaders(bytes, view, header)
  const varHeaderByName = new Map(varHeaders.map((v) => [v.name, v]))

  const sessionInfoYaml = readCString(bytes, header.sessionInfoOffset, header.sessionInfoLen)

  const dataStart = header.varBuf[0]?.bufOffset ?? 0
  const bufLen = header.bufLen
  const numRows = bufLen > 0 ? Math.max(0, Math.floor((buffer.byteLength - dataStart) / bufLen)) : 0

  function hasChannel(name: string): boolean {
    return varHeaderByName.has(name)
  }

  function getChannel(name: string): Float64Array {
    const varHeader = varHeaderByName.get(name)
    if (!varHeader) {
      throw new Error(`Channel "${name}" not found in .ibt file`)
    }
    const out = new Float64Array(numRows)
    for (let row = 0; row < numRows; row++) {
      const rowStart = dataStart + row * bufLen
      out[row] = readScalar(view, rowStart + varHeader.offset, varHeader.type)
    }
    return out
  }

  return {
    header,
    varHeaders,
    sessionInfoYaml,
    numRows,
    hasChannel,
    getChannel,
  }
}
