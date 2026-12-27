import { describe, expect, test } from 'vitest'
import { DEFAULT_CONFIG, addGroup, addSag, totalVehicles, updateGroup, updateSag, withCourseLength } from './config'
import { FIXED_DT, Simulation } from './simulation'
import { config, group, minGap, run } from './testUtils'
import type { SimParams } from './types'

describe('衝突防止', () => {
  test.each<[string, Partial<SimParams>]>([
    ['2車線・最短コース・揺らぎ最大', { courseLength: 2000, fluctuationStrength: 1 }],
    ['3車線・最短コース・揺らぎ最大', { courseLength: 2000, laneCount: 3, fluctuationStrength: 1 }],
    [
      '走行車線の規制',
      { courseLength: 2000, closure: { enabled: true, position: 1900, length: 300, lane: 0, zipper: true } },
    ],
    [
      '3車線で中央を規制',
      { laneCount: 3, closure: { enabled: true, position: 500, length: 500, lane: 1, zipper: true } },
    ],
    [
      '車線変更マージンなし',
      { fluctuationStrength: 1, overtakeCars: 10, returnCars: 0, safeFrontCars: 0, safeRearCars: 0 },
    ],
  ])('%s でも車体が重ならない', (_, params) => {
    const sim = new Simulation(config(params))
    let min = minGap(sim)
    run(sim, 180, () => (min = Math.min(min, minGap(sim))))
    expect(min).toBeGreaterThan(0)
    for (const c of sim.vehicles) {
      expect(c.v).toBeGreaterThanOrEqual(0)
      expect(c.s).toBeGreaterThanOrEqual(0)
      expect(c.s).toBeLessThan(sim.courseLength)
    }
  })

  test('走行中に台数と速度を変えても重ならない', () => {
    const sim = new Simulation(config({ courseLength: 2000 }, [group(1, 20, 140)]))
    let min = Infinity
    const track = () => (min = Math.min(min, minGap(sim)))
    for (const [count, speed] of [[100, 140], [100, 40], [30, 140], [100, 60]]) {
      sim.setConfig(config({ courseLength: 2000 }, [group(1, count, speed)]))
      expect(sim.vehicles).toHaveLength(count)
      track()
      run(sim, 20, track)
    }
    expect(min).toBeGreaterThan(0)
  })
})

describe('走行と追い越し', () => {
  test('単独なら最大加速度以内で目標速度に達し、追い越さない', () => {
    const sim = new Simulation(config({ fluctuationEnabled: false }, [group(1, 1, 100)]))
    sim.vehicles[0].v = 0
    let maxA = 0
    run(sim, 60, () => (maxA = Math.max(maxA, sim.vehicles[0].a)))
    expect(maxA).toBeLessThanOrEqual(2)
    expect(sim.vehicles[0].v * 3.6).toBeCloseTo(100, 0)
    expect(sim.vehicles[0].lane).toBe(0)
  })

  test('速い車は右車線から遅い車を追い越して左車線へ戻る', () => {
    const groups = [group(1, 1, 100), group(2, 1, 60)]
    const sim = new Simulation(config({ fluctuationEnabled: false }, groups))
    const fast = sim.vehicles.find((c) => c.groupId === 1)!
    const slow = sim.vehicles.find((c) => c.groupId === 2)!
    Object.assign(slow, { s: 200, lane: 0, fromLane: 0 })
    Object.assign(fast, { s: 0, lane: 0, fromLane: 0 })
    const lanes = [0]
    let changing = 0
    run(sim, 60, () => {
      if (fast.lane !== lanes.at(-1)) lanes.push(fast.lane)
      if (fast.laneProgress < 1) changing += FIXED_DT
    })
    expect(lanes).toEqual([0, 1, 0])
    expect(changing / 2).toBeGreaterThan(1.5)
    expect(changing / 2).toBeLessThan(2.0)
    expect(slow.lane).toBe(0)
  })

  test('隣の車線がふさがっていれば追い越さずに追従する', () => {
    const groups = [group(1, 1, 100), group(2, 2, 60)]
    const sim = new Simulation(config({ fluctuationEnabled: false }, groups))
    const fast = sim.vehicles.find((c) => c.groupId === 1)!
    const [a, b] = sim.vehicles.filter((c) => c.groupId === 2)
    Object.assign(a, { s: 100, lane: 0, fromLane: 0 })
    Object.assign(fast, { s: 60, lane: 0, fromLane: 0 })
    // 追い越し車線の車は復帰しないように留め、fast の真横に並走させる
    Object.assign(b, { s: 60, lane: 1, fromLane: 1, v: a.v })
    fast.v = a.v
    run(sim, 20, () => {
      b.cooldown = 1
      b.s = fast.s
      expect(fast.lane).toBe(0)
    })
    expect(fast.v * 3.6).toBeLessThan(65)
  })
})

describe('サグ部', () => {
  /** 1台だけ走らせて、サグ部の中と外での最低速度 [km/h] を測る */
  function lowestSpeeds(slowsAtSag: boolean) {
    const sag = { id: 1, position: 2900, length: 400, drop: 0.2 } // コースの始点をまたぐ
    const groups = [{ ...group(1, 1, 100), slowsAtSag }]
    const sim = new Simulation(config({ fluctuationEnabled: false, sags: [sag] }, groups))
    const [car] = sim.vehicles
    car.s = 2000
    let inside = Infinity
    let braked = false
    run(sim, 60, () => {
      const inSag = car.s >= 2900 || car.s < 300
      if (inSag) inside = Math.min(inside, car.v * 3.6)
      braked ||= car.braking
    })
    return { inside, after: car.v * 3.6, braked }
  }

  test('影響を受けるグループは緩やかに減速し、抜けると目標速度へ戻る', () => {
    const { inside, after, braked } = lowestSpeeds(true)
    expect(inside).toBeGreaterThan(79)
    expect(inside).toBeLessThan(85)
    expect(after).toBeGreaterThan(97)
    expect(braked).toBe(false)
  })

  test('影響を受けないグループは減速しない', () => {
    expect(lowestSpeeds(false).inside).toBeGreaterThan(99)
  })

  test('グループの設定は走行中の車両にもすぐ反映される', () => {
    const sim = new Simulation(config())
    run(sim, 1)
    const groups = updateGroup(DEFAULT_CONFIG.groups, 2, { slowsAtSag: false })
    sim.setConfig(config({}, groups))
    expect(sim.elapsed).toBeGreaterThan(0)
    for (const c of sim.vehicles) expect(c.slowsAtSag).toBe(c.groupId !== 2)
  })

  test('追加は3か所まで。コース長を変えても同じ場所に残る', () => {
    let params = DEFAULT_CONFIG.params
    for (let i = 0; i < 5; i++) params = addSag(params)
    expect(params.sags).toHaveLength(3)
    params = updateSag(params, 1, { position: 2990 })
    params = withCourseLength(params, 2000)
    expect(params.sags.map((s) => s.position)).toEqual([1990, 1000, 1500])
  })
})

describe('時間の進め方', () => {
  test('10倍速でも等倍と同じ結果になる', () => {
    const x1 = new Simulation(config())
    const x10 = new Simulation(config())
    // 2進数で割り切れる刻みにして、端数の丸めによるステップ数のずれを避ける
    for (let i = 0; i < 640; i++) x1.advance(1 / 64, 1)
    for (let i = 0; i < 64; i++) x10.advance(1 / 64, 10)
    expect(x10.elapsed).toBeCloseTo(x1.elapsed, 6)
    expect(x10.vehicles).toEqual(x1.vehicles)
  })

  test('長い空白のあとでも一度に進む量は制限される', () => {
    const sim = new Simulation(config())
    sim.advance(3600, 10)
    expect(sim.elapsed).toBeLessThanOrEqual(1 + 1e-6)
  })

  test('リセットで同じ初期状態に戻る', () => {
    const sim = new Simulation(config())
    const initial = structuredClone(sim.vehicles)
    run(sim, 5)
    sim.reset()
    expect(sim.vehicles).toEqual(initial)
    expect(sim.elapsed).toBe(0)
  })
})

describe('統計', () => {
  test('既定の設定で渋滞が発生し、履歴は直近60秒に収まる', () => {
    const sim = new Simulation(config())
    expect(sim.stats().total).toBe(100)
    let peak = 0
    run(sim, 180, () => (peak = Math.max(peak, sim.stats().jammedCount)))
    expect(peak).toBeGreaterThanOrEqual(10)
    const span = sim.history.at(-1)!.t - sim.history[0].t
    expect(span).toBeGreaterThan(58)
    expect(span).toBeLessThanOrEqual(60.01)
  })

  test('0台でも計算が破綻しない', () => {
    const sim = new Simulation(config({}, []))
    run(sim, 1)
    expect(sim.stats()).toMatchObject({ total: 0, avgKmh: 0, jammedRatio: 0 })
  })
})

describe('グループ設定の検証', () => {
  test('合計が100台を超えないように抑える', () => {
    const groups = updateGroup(DEFAULT_CONFIG.groups, 2, { count: 90 })
    expect(groups[1].count).toBe(10)
    expect(totalVehicles(groups)).toBe(100)
  })

  test('無効なグループを有効に戻すときも上限を守る', () => {
    let groups = updateGroup(DEFAULT_CONFIG.groups, 1, { enabled: false })
    groups = updateGroup(groups, 2, { count: 60 })
    groups = updateGroup(groups, 1, { enabled: true })
    expect(groups[0].count).toBe(35)
  })

  test('速度は40〜140km/hに収め、グループは5つまで', () => {
    expect(updateGroup(DEFAULT_CONFIG.groups, 1, { speedKmh: 300 })[0].speedKmh).toBe(140)
    expect(updateGroup(DEFAULT_CONFIG.groups, 1, { speedKmh: 1 })[0].speedKmh).toBe(40)
    let groups = DEFAULT_CONFIG.groups
    for (let i = 0; i < 5; i++) groups = addGroup(groups)
    expect(groups).toHaveLength(5)
    expect(totalVehicles(groups)).toBe(100)
  })
})
