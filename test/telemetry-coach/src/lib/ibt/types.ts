export const IbtVarType = {
  Char: 0,
  Bool: 1,
  Int: 2,
  BitField: 3,
  Float: 4,
  Double: 5,
} as const

export type IbtVarType = (typeof IbtVarType)[keyof typeof IbtVarType]

export const IBT_VAR_TYPE_SIZE: Record<IbtVarType, number> = {
  [IbtVarType.Char]: 1,
  [IbtVarType.Bool]: 1,
  [IbtVarType.Int]: 4,
  [IbtVarType.BitField]: 4,
  [IbtVarType.Float]: 4,
  [IbtVarType.Double]: 8,
}

export interface IbtVarHeader {
  type: IbtVarType
  /** offset in bytes from the start of a telemetry row */
  offset: number
  /** number of values (>1 for array channels) */
  count: number
  name: string
  desc: string
  unit: string
}

export interface IbtVarBuf {
  tickCount: number
  bufOffset: number
}

export interface IbtHeader {
  ver: number
  status: number
  tickRate: number
  sessionInfoUpdate: number
  sessionInfoLen: number
  sessionInfoOffset: number
  numVars: number
  varHeaderOffset: number
  numBuf: number
  bufLen: number
  varBuf: IbtVarBuf[]
}

export interface ParsedIbt {
  header: IbtHeader
  varHeaders: IbtVarHeader[]
  sessionInfoYaml: string
  numRows: number
  hasChannel(name: string): boolean
  /** Decode a scalar (or first element of an array) channel across every row. */
  getChannel(name: string): Float64Array
}
