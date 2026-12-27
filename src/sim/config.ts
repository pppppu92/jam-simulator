import type { GroupConfig, Sag, SimConfig, SimParams } from './types'

export const MAX_VEHICLES = 100
export const MAX_GROUPS = 5
export const SPEED_MIN_KMH = 40
export const SPEED_MAX_KMH = 140
export const MAX_SAGS = 3
export const SAG_LENGTH_MIN = 100
export const SAG_LENGTH_MAX = 1000
export const CLOSURE_LENGTH_MIN = 100
export const CLOSURE_LENGTH_MAX = 1000
export const SAG_DROP_MIN = 0.05
export const SAG_DROP_MAX = 0.5

export const GROUP_COLORS = ['#3b82f6', '#facc15', '#ef4444', '#a855f7', '#f8fafc']

export const DEFAULT_PARAMS: SimParams = {
  courseLength: 3000,
  laneCount: 2,
  overtakeCars: 3,
  returnCars: 4,
  safeFrontCars: 2,
  safeRearCars: 2,
  fluctuationEnabled: true,
  fluctuationStrength: 0.5,
  sags: [],
  closure: { enabled: false, position: 1500, length: 300, lane: 1, zipper: true },
}

export const DEFAULT_GROUPS: GroupConfig[] = [
  { id: 1, enabled: true, count: 85, speedKmh: 100, color: GROUP_COLORS[0], slowsAtSag: true },
  { id: 2, enabled: true, count: 10, speedKmh: 80, color: GROUP_COLORS[1], slowsAtSag: true },
  { id: 3, enabled: true, count: 5, speedKmh: 81, color: GROUP_COLORS[2], slowsAtSag: true },
]

export const DEFAULT_CONFIG: SimConfig = { groups: DEFAULT_GROUPS, params: DEFAULT_PARAMS }

export function totalVehicles(groups: GroupConfig[]): number {
  return groups.reduce((sum, g) => sum + (g.enabled ? g.count : 0), 0)
}

/** 有効な他グループの台数を差し引いた、このグループに設定できる最大台数 */
export function maxCountFor(groups: GroupConfig[], id: number): number {
  return MAX_VEHICLES - totalVehicles(groups.filter((g) => g.id !== id))
}

/** グループを部分更新する。合計が100台を超えないよう、更新したグループ側の台数を抑える */
export function updateGroup(
  groups: GroupConfig[],
  id: number,
  patch: Partial<Omit<GroupConfig, 'id'>>,
): GroupConfig[] {
  return groups.map((g) => {
    if (g.id !== id) return g
    const next = { ...g, ...patch }
    const limit = next.enabled ? maxCountFor(groups, id) : MAX_VEHICLES
    return {
      ...next,
      count: clampInt(next.count, 0, limit),
      speedKmh: clampInt(next.speedKmh, SPEED_MIN_KMH, SPEED_MAX_KMH),
    }
  })
}

export function addGroup(groups: GroupConfig[]): GroupConfig[] {
  if (groups.length >= MAX_GROUPS) return groups
  const used = new Set(groups.map((g) => g.id))
  let id = 1
  while (used.has(id)) id++
  const count = Math.min(5, MAX_VEHICLES - totalVehicles(groups))
  const next = { id, enabled: true, count, speedKmh: 90, color: GROUP_COLORS[id - 1], slowsAtSag: true }
  return [...groups, next].sort((a, b) => a.id - b.id)
}

export function removeGroup(groups: GroupConfig[], id: number): GroupConfig[] {
  return groups.filter((g) => g.id !== id)
}

/** コース長を変える。サグ部と規制は円周上の同じ場所に残るよう、位置を比例させる */
export function withCourseLength(params: SimParams, courseLength: number): SimParams {
  const k = courseLength / params.courseLength
  const move = <T extends { position: number }>(x: T): T => ({
    ...x,
    position: wrapPosition(x.position * k, courseLength),
  })
  return { ...params, courseLength, sags: params.sags.map(move), closure: move(params.closure) }
}

/** 車線数を変える。いちばん右の車線を規制していたら、変更後もいちばん右を規制する */
export function withLaneCount(params: SimParams, laneCount: 2 | 3): SimParams {
  const { closure } = params
  const rightmost = closure.lane === params.laneCount - 1
  const lane = rightmost ? laneCount - 1 : Math.min(closure.lane, laneCount - 1)
  return { ...params, laneCount, closure: { ...closure, lane } }
}

/** サグ部を1つ加える。既存のサグ部となるべく離れるよう、1/4周ずつずらして置く */
export function addSag(params: SimParams): SimParams {
  if (params.sags.length >= MAX_SAGS) return params
  const used = new Set(params.sags.map((s) => s.id))
  let id = 1
  while (used.has(id)) id++
  const position = wrapPosition((params.courseLength * id) / 4, params.courseLength)
  const sag = { id, position, length: 300, drop: 0.3 }
  return { ...params, sags: [...params.sags, sag].sort((a, b) => a.id - b.id) }
}

export function updateSag(params: SimParams, id: number, patch: Partial<Omit<Sag, 'id'>>): SimParams {
  return { ...params, sags: params.sags.map((s) => (s.id === id ? { ...s, ...patch } : s)) }
}

export function removeSag(params: SimParams, id: number): SimParams {
  return { ...params, sags: params.sags.filter((s) => s.id !== id) }
}

/** スライダーの刻み（10m）に丸め、コース内に収める */
function wrapPosition(position: number, courseLength: number): number {
  return (Math.round(position / 10) * 10) % courseLength
}

function clampInt(x: number, min: number, max: number): number {
  if (!Number.isFinite(x)) return min
  return Math.min(max, Math.max(min, Math.round(x)))
}
