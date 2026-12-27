import { DEFAULT_CONFIG } from './config'
import { CAR_LENGTH, FIXED_DT } from './simulation'
import type { Simulation } from './simulation'
import type { GroupConfig, SimConfig, SimParams, Vehicle } from './types'

export function config(params: Partial<SimParams> = {}, groups = DEFAULT_CONFIG.groups): SimConfig {
  return { groups, params: { ...DEFAULT_CONFIG.params, ...params } }
}

export function group(id: number, count: number, speedKmh: number): GroupConfig {
  return { id, enabled: true, count, speedKmh, color: '#fff', slowsAtSag: true }
}

/** 車体が占有している車線（描画上、元の車線から抜けきるまでは両方） */
export function lanesOf(c: Vehicle): number[] {
  return c.laneProgress < 0.6 ? [c.lane, c.fromLane] : [c.lane]
}

/** 同じ車線にいる車どうしの最小の車体間隔 */
export function minGap(sim: Simulation): number {
  let min = Infinity
  for (let lane = 0; lane < sim.laneCount; lane++) {
    const s = sim.vehicles
      .filter((c) => lanesOf(c).includes(lane))
      .map((c) => c.s)
      .sort((a, b) => a - b)
    if (s.length < 2) continue
    s.forEach((x, i) => {
      const next = i + 1 < s.length ? s[i + 1] : s[0] + sim.courseLength
      min = Math.min(min, next - x - CAR_LENGTH)
    })
  }
  return min
}

export function run(sim: Simulation, seconds: number, each?: () => void): void {
  for (let i = 0; i < seconds / FIXED_DT; i++) {
    sim.step()
    each?.()
  }
}
