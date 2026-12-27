import { describe, expect, test } from 'vitest'
import { DEFAULT_CONFIG, withLaneCount } from './config'
import { Simulation } from './simulation'
import { config, lanesOf, minGap, run } from './testUtils'
import type { Vehicle } from './types'

describe('1車線規制', () => {
  test.each([
    [2, 0],
    [2, 1],
    [3, 0],
    [3, 1],
    [3, 2],
  ] as const)('%i車線で車線%iを規制しても、区間に入らず、詰まりきらずに流れ続ける', (laneCount, lane) => {
    const closure = { enabled: true, position: 1500, length: 300, lane, zipper: true }
    const sim = new Simulation(config({ laneCount, closure }))
    const inside = (c: Vehicle) => c.s >= 1500 && c.s < 1800
    let passed = 0
    let was = sim.vehicles.map(inside)
    run(sim, 180, () => {
      const now = sim.vehicles.map(inside)
      now.forEach((x, i) => {
        if (x && !was[i] && sim.elapsed > 120) passed++
        if (x) expect(lanesOf(sim.vehicles[i])).not.toContain(lane)
      })
      was = now
    })
    // 最後の60秒も止まりきらずに通り抜けている（実測は1車線あたり毎分20台前後）
    expect(passed).toBeGreaterThan(10)
  })

  test('ファスナー合流では両車線に均等に並び、OFFでは規制側の車線に車がたまる', () => {
    /** 規制の手前 100〜200m にいる車のうち、規制側の車線にいる割合 */
    const closedShare = (zipper: boolean) => {
      const closure = { enabled: true, position: 1500, length: 300, lane: 1, zipper }
      const sim = new Simulation(config({ fluctuationEnabled: false, closure }))
      let total = 0
      let closed = 0
      run(sim, 360, () => {
        if (sim.elapsed < 180) return
        for (const c of sim.vehicles) {
          if (c.s < 1300 || c.s >= 1400) continue
          total++
          if (c.lane === 1) closed++
        }
      })
      return closed / total
    }
    const on = closedShare(true)
    expect(on).toBeGreaterThan(0.35)
    expect(on).toBeLessThan(0.55)
    expect(closedShare(false)).toBeGreaterThan(on + 0.1)
  })

  test('走行中にオン・オフしても重ならず、解除後は元の流れに戻る', () => {
    const base = { courseLength: 2000, fluctuationEnabled: false }
    const closure = { enabled: true, position: 500, length: 1000, lane: 1, zipper: true }
    const sim = new Simulation(config(base))
    let min = Infinity
    const track = () => (min = Math.min(min, minGap(sim)))
    run(sim, 20, track)
    sim.setConfig(config({ ...base, closure }))
    run(sim, 90, track)
    const jammed = sim.stats().avgKmh
    sim.setConfig(config({ ...base, closure: { ...closure, enabled: false } }))
    run(sim, 90, track)
    expect(min).toBeGreaterThan(0)
    expect(sim.stats().avgKmh).toBeGreaterThan(jammed + 10)
  })

  test('車線数を変えても、いちばん右の規制は右のまま', () => {
    const three = withLaneCount(DEFAULT_CONFIG.params, 3)
    expect(three.closure.lane).toBe(2)
    expect(withLaneCount(three, 2).closure.lane).toBe(1)
  })
})
