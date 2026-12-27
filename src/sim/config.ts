import type { GroupConfig, SimConfig, SimParams } from './types'

export const MAX_VEHICLES = 100
export const MAX_GROUPS = 5
export const SPEED_MIN_KMH = 40
export const SPEED_MAX_KMH = 140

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
}

export const DEFAULT_GROUPS: GroupConfig[] = [
  { id: 1, enabled: true, count: 85, speedKmh: 100, color: GROUP_COLORS[0] },
  { id: 2, enabled: true, count: 10, speedKmh: 80, color: GROUP_COLORS[1] },
  { id: 3, enabled: true, count: 5, speedKmh: 81, color: GROUP_COLORS[2] },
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
  const next = { id, enabled: true, count, speedKmh: 90, color: GROUP_COLORS[id - 1] }
  return [...groups, next].sort((a, b) => a.id - b.id)
}

export function removeGroup(groups: GroupConfig[], id: number): GroupConfig[] {
  return groups.filter((g) => g.id !== id)
}

function clampInt(x: number, min: number, max: number): number {
  if (!Number.isFinite(x)) return min
  return Math.min(max, Math.max(min, Math.round(x)))
}
