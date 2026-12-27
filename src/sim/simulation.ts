import { MAX_VEHICLES } from './config'
import type { GroupConfig, SimConfig, SimParams, SimStats, SpeedSample, Vehicle } from './types'

export const CAR_LENGTH = 4.5
export const FIXED_DT = 1 / 60
export const HISTORY_SECONDS = 60
/** ヒートマップ用に道路を分割する区間数 */
export const HEAT_SEGMENTS = 90

const A_MAX = 2.0
const B_COMFORT = 3.0
const B_MAX = 6.0
const MIN_GAP = 2.0
const TIME_HEADWAY = 1.2
/** 強制クランプで必ず残す車間 [m] */
const HARD_GAP = 0.5
/** 運転者の反応の鈍さ（加速度の一次遅れ時定数）[s]。これが車群の不安定性を生む */
const RESPONSE_LAG = 0.9

const LANE_CHANGE_TIME = 1.8
/** ここまで進むと車体が元の車線から抜けたとみなす */
const LANE_CLEAR_PROGRESS = 0.6
const LANE_COOLDOWN = 1.5
/** 前車がこの差以上遅ければ追い越したいとみなす [m/s]。81km/hと80km/hの差(0.28)より小さくする */
const SPEED_ADVANTAGE = 0.1

const JAM_SPEED = 40 / 3.6
const HISTORY_INTERVAL = 0.5
const HEAT_INTERVAL = 0.1
/** 1フレームで取り込む実時間の上限 [s]。タブ復帰時などの暴走を防ぐ */
const MAX_FRAME_TIME = 0.1

interface Neighbor {
  vehicle: Vehicle
  /** 車体間の距離 [m] */
  gap: number
}

/** 目標安全車間距離 d_safe = s0 + T * v */
export function safeDistance(v: number): number {
  return MIN_GAP + TIME_HEADWAY * v
}

/** UIから独立した円形コースの交通流シミュレーション */
export class Simulation {
  vehicles: Vehicle[] = []
  history: SpeedSample[] = []
  /** 区間ごとの順調度 0（停止）〜1（目標速度どおり） */
  readonly heat = new Float32Array(HEAT_SEGMENTS).fill(1)
  elapsed = 0

  private groups: GroupConfig[]
  private params: SimParams
  private readonly seed: number
  private rngState = 0
  private nextId = 1
  private accumulator = 0
  private historyTimer = 0
  private heatTimer = 0

  constructor(config: SimConfig, seed = 20261228) {
    this.groups = config.groups
    this.params = config.params
    this.seed = seed
    this.reset()
  }

  get courseLength(): number {
    return this.params.courseLength
  }

  get laneCount(): number {
    return this.params.laneCount
  }

  /** 同じ設定なら毎回同じ初期配置になる（条件を変えた比較がしやすいように） */
  reset(): void {
    this.rngState = this.seed
    this.nextId = 1
    this.elapsed = 0
    this.accumulator = 0
    this.historyTimer = 0
    this.heatTimer = 0
    this.history = []
    this.heat.fill(1)
    this.vehicles = []

    const order: GroupConfig[] = []
    for (const g of this.groups) {
      for (let i = 0; i < this.wantedCount(g) && order.length < MAX_VEHICLES; i++) order.push(g)
    }
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1))
      ;[order[i], order[j]] = [order[j], order[i]]
    }
    const lanes = this.params.laneCount
    const spacing = this.courseLength / Math.max(1, order.length)
    const roomyV = Math.max(0, (spacing * lanes - CAR_LENGTH - MIN_GAP) / TIME_HEADWAY)
    order.forEach((g, i) => {
      this.vehicles.push(this.createVehicle(g, i * spacing, i % lanes, roomyV))
    })
    this.updateFlags()
    this.recordHistory()
  }

  /** 設定を反映する。コース形状の変更時だけ配置をやり直し、それ以外は走行中の車両に適用する */
  setConfig(config: SimConfig): void {
    const shapeChanged =
      config.params.courseLength !== this.params.courseLength ||
      config.params.laneCount !== this.params.laneCount
    this.groups = config.groups
    this.params = config.params
    if (shapeChanged) {
      this.reset()
      return
    }
    this.syncVehicles()
    this.updateFlags()
  }

  /** 実時間 realDt 秒ぶんを timeScale 倍速で進める。内部は常に固定ステップ */
  advance(realDt: number, timeScale: number): void {
    this.accumulator += Math.min(Math.max(realDt, 0), MAX_FRAME_TIME) * timeScale
    while (this.accumulator >= FIXED_DT) {
      this.step()
      this.accumulator -= FIXED_DT
    }
  }

  /** 描画用の位置。固定ステップの端数を補ってカクつきを防ぐ */
  renderPosition(vehicle: Vehicle): number {
    return this.wrap(vehicle.s + vehicle.v * this.accumulator)
  }

  stats(): SimStats {
    const total = this.vehicles.length
    let sum = 0
    let jammedCount = 0
    for (const c of this.vehicles) {
      sum += c.v
      if (c.jammed) jammedCount++
    }
    return {
      total,
      avgKmh: total ? (sum / total) * 3.6 : 0,
      jammedCount,
      jammedRatio: total ? jammedCount / total : 0,
      elapsed: this.elapsed,
    }
  }

  /** 1固定ステップ進める */
  step(): void {
    for (const c of this.vehicles) this.decideLane(c)

    // 全車の加速度と移動上限を、同じ時点の状態から求めてから一斉に動かす
    const moves = this.vehicles.map((c) => this.planMove(c))
    this.vehicles.forEach((c, i) => {
      const { accel, room, leaderV } = moves[i]
      c.a = accel
      c.v = Math.max(0, c.v + accel * FIXED_DT)
      let ds = c.v * FIXED_DT
      // 前車は後退しないので、移動前の車間以内に抑えれば追突は起こり得ない
      if (ds > room) {
        ds = room
        c.v = Math.min(c.v, leaderV)
      }
      c.s = this.wrap(c.s + ds)
      this.updateTimers(c)
    })

    this.elapsed += FIXED_DT
    this.updateFlags()

    this.historyTimer += FIXED_DT
    if (this.historyTimer >= HISTORY_INTERVAL) {
      this.historyTimer -= HISTORY_INTERVAL
      this.recordHistory()
    }
    this.heatTimer += FIXED_DT
    if (this.heatTimer >= HEAT_INTERVAL) {
      this.heatTimer -= HEAT_INTERVAL
      this.updateHeat()
    }
  }

  private planMove(c: Vehicle): { accel: number; room: number; leaderV: number } {
    let command = A_MAX * (1 - (c.v / c.targetV) ** 4)
    let room = Infinity
    let leaderV = Infinity
    // 車線変更中は両方の車線の前車に注意する
    const lanes = this.occupies(c, c.fromLane) ? [c.lane, c.fromLane] : [c.lane]
    for (const lane of new Set(lanes)) {
      const ahead = this.findAhead(c, lane)
      if (!ahead) continue
      command = Math.min(command, followAccel(c, ahead))
      const r = Math.max(0, ahead.gap - HARD_GAP)
      if (r < room) {
        room = r
        leaderV = ahead.vehicle.v
      }
    }
    if (c.dawdle > 0) {
      command = Math.min(command, -(0.5 + 2.5 * this.params.fluctuationStrength))
    }
    command = Math.max(-B_MAX, command)
    // 強い制動が必要なときは遅れなしで反応させる
    const accel =
      command < -B_COMFORT ? command : c.a + ((command - c.a) * FIXED_DT) / RESPONSE_LAG
    return { accel, room, leaderV }
  }

  private updateTimers(c: Vehicle): void {
    if (c.laneProgress < 1) {
      c.laneProgress = Math.min(1, c.laneProgress + FIXED_DT / LANE_CHANGE_TIME)
      if (c.laneProgress === 1) {
        c.fromLane = c.lane
        c.cooldown = LANE_COOLDOWN
      }
    } else if (c.cooldown > 0) {
      c.cooldown -= FIXED_DT
    }

    const { fluctuationEnabled, fluctuationStrength } = this.params
    if (!fluctuationEnabled) {
      c.dawdle = 0
    } else if (c.dawdle > 0) {
      c.dawdle -= FIXED_DT
    } else if (this.random() < (fluctuationStrength / 30) * FIXED_DT) {
      // 強度1で1台あたり平均30秒に1回、2〜5秒のブレーキ
      c.dawdle = 2 + 3 * this.random()
    }
  }

  private decideLane(c: Vehicle): void {
    if (c.laneProgress < 1 || c.cooldown > 0) return
    const ahead = this.findAhead(c, c.lane)

    if (c.lane < this.params.laneCount - 1 && this.wantsToPass(c, ahead)) {
      if (this.isLaneSafe(c, c.lane + 1, this.params.safeRearCars)) this.startLaneChange(c, c.lane + 1)
      return
    }
    if (c.lane > 0) {
      const target = c.lane - 1
      // 戻った直後にまた追い越したくなるなら「前方が空いている」とはいえない
      if (this.wantsToPass(c, this.findAhead(c, target))) return
      const rearCars = Math.max(this.params.returnCars, this.params.safeRearCars)
      if (this.isLaneSafe(c, target, rearCars)) this.startLaneChange(c, target)
    }
  }

  /** 自分より遅い前車に「安全車間距離 + N車身」以内まで近づいたか */
  private wantsToPass(c: Vehicle, ahead: Neighbor | null): boolean {
    if (!ahead || ahead.vehicle.v > c.targetV - SPEED_ADVANTAGE) return false
    return ahead.gap <= safeDistance(c.v) + this.params.overtakeCars * CAR_LENGTH
  }

  /** 車身数のマージンに加え、速度差があっても通常減速で間に合うかを確かめる */
  private isLaneSafe(c: Vehicle, lane: number, rearCars: number): boolean {
    const ahead = this.findAhead(c, lane)
    if (ahead) {
      const need = MIN_GAP + brakingDistance(c.v - ahead.vehicle.v)
      if (ahead.gap < Math.max(this.params.safeFrontCars * CAR_LENGTH, need)) return false
    }
    const behind = this.findBehind(c, lane)
    if (behind) {
      const need = MIN_GAP + brakingDistance(behind.vehicle.v - c.v)
      if (behind.gap < Math.max(rearCars * CAR_LENGTH, need)) return false
    }
    return true
  }

  private startLaneChange(c: Vehicle, lane: number): void {
    c.fromLane = c.lane
    c.lane = lane
    c.laneProgress = 0
  }

  private occupies(c: Vehicle, lane: number): boolean {
    return c.lane === lane || (c.fromLane === lane && c.laneProgress < LANE_CLEAR_PROGRESS)
  }

  private findAhead(c: Vehicle, lane: number): Neighbor | null {
    return this.findNearest(c, lane, 1)
  }

  private findBehind(c: Vehicle, lane: number): Neighbor | null {
    return this.findNearest(c, lane, -1)
  }

  private findNearest(c: Vehicle, lane: number, direction: 1 | -1): Neighbor | null {
    let best: Vehicle | null = null
    let bestDistance = Infinity
    for (const o of this.vehicles) {
      if (o === c || !this.occupies(o, lane)) continue
      const d = this.wrap((o.s - c.s) * direction)
      if (d < bestDistance) {
        bestDistance = d
        best = o
      }
    }
    return best && { vehicle: best, gap: bestDistance - CAR_LENGTH }
  }

  private wrap(s: number): number {
    const L = this.courseLength
    const r = s % L
    // 負の極小値に L を足すと丸めで L になり得るので 0 に寄せる
    const p = r < 0 ? r + L : r
    return p >= L ? 0 : p
  }

  private wantedCount(g: GroupConfig): number {
    return g.enabled ? g.count : 0
  }

  private createVehicle(g: GroupConfig, s: number, lane: number, maxV: number): Vehicle {
    const targetV = g.speedKmh / 3.6
    return {
      id: this.nextId++,
      groupId: g.id,
      color: g.color,
      s,
      v: Math.min(targetV, maxV),
      a: 0,
      targetV,
      lane,
      fromLane: lane,
      laneProgress: 1,
      cooldown: LANE_COOLDOWN * this.random(),
      dawdle: 0,
      braking: false,
      jammed: false,
    }
  }

  /** グループ設定と走行中の車両を一致させる */
  private syncVehicles(): void {
    const remaining = new Map(this.groups.map((g) => [g.id, this.wantedCount(g)]))
    this.vehicles = this.vehicles.filter((c) => {
      const left = remaining.get(c.groupId) ?? 0
      if (left <= 0) return false
      remaining.set(c.groupId, left - 1)
      return true
    })
    for (const g of this.groups) {
      for (const c of this.vehicles) {
        if (c.groupId !== g.id) continue
        c.targetV = g.speedKmh / 3.6
        c.color = g.color
      }
      const missing = remaining.get(g.id) ?? 0
      for (let i = 0; i < missing && this.vehicles.length < MAX_VEHICLES; i++) this.insertVehicle(g)
    }
  }

  /** 全車線でいちばん広い車間の中央に1台加える */
  private insertVehicle(g: GroupConfig): void {
    let bestGap = -Infinity
    let s = 0
    let lane = 0
    let leaderV = Infinity
    for (let l = 0; l < this.params.laneCount; l++) {
      const occupants = this.vehicles.filter((c) => this.occupies(c, l))
      if (occupants.length === 0) {
        this.vehicles.push(this.createVehicle(g, this.random() * this.courseLength, l, Infinity))
        return
      }
      for (const c of occupants) {
        // 車線に1台だけなら前車は存在せず、1周ぶんが空いている
        const ahead = this.findAhead(c, l)
        const gap = ahead ? ahead.gap : this.courseLength - CAR_LENGTH
        if (gap > bestGap) {
          bestGap = gap
          s = this.wrap(c.s + (gap + CAR_LENGTH) / 2)
          lane = l
          leaderV = ahead ? ahead.vehicle.v : c.v
        }
      }
    }
    this.vehicles.push(this.createVehicle(g, s, lane, leaderV))
  }

  private updateFlags(): void {
    for (const c of this.vehicles) {
      // しきい値に幅を持たせてランプのちらつきを防ぐ
      c.braking = c.v < 0.5 || c.a < (c.braking ? -0.2 : -0.6)
      c.jammed = c.v <= JAM_SPEED || c.v <= c.targetV * 0.5
    }
  }

  private recordHistory(): void {
    this.history.push({ t: this.elapsed, avgKmh: this.stats().avgKmh })
    while (this.history[0].t < this.elapsed - HISTORY_SECONDS - 1e-6) this.history.shift()
  }

  private updateHeat(): void {
    const sum = new Float32Array(HEAT_SEGMENTS)
    const count = new Uint8Array(HEAT_SEGMENTS)
    for (const c of this.vehicles) {
      const i = Math.floor((c.s / this.courseLength) * HEAT_SEGMENTS)
      sum[i] += Math.min(1, c.v / c.targetV)
      count[i]++
    }
    for (let i = 0; i < HEAT_SEGMENTS; i++) {
      // 車がいない区間は、直前の状態からゆっくり「順調」に戻す
      const [target, rate] = count[i] ? [sum[i] / count[i], 0.15] : [1, 0.03]
      this.heat[i] += (target - this.heat[i]) * rate
    }
  }

  /** 再現可能な乱数 (mulberry32) */
  private random(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) | 0
    let t = this.rngState
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 前車への追従加速度 (IDM+)。同じ速度で走る前車に対し、d < d_safe で減速、d > d_safe で加速になる */
function followAccel(c: Vehicle, ahead: Neighbor): number {
  const closing = (c.v * (c.v - ahead.vehicle.v)) / (2 * Math.sqrt(A_MAX * B_COMFORT))
  const desired = Math.max(MIN_GAP, safeDistance(c.v) + closing)
  const gap = Math.max(ahead.gap, 0.1)
  return A_MAX * (1 - (desired / gap) ** 2)
}

function brakingDistance(closingSpeed: number): number {
  return closingSpeed > 0 ? closingSpeed ** 2 / (2 * B_COMFORT) : 0
}
