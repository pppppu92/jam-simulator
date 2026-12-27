import { HEAT_SEGMENTS, MERGE_TAPER } from '../sim/simulation'
import type { Simulation } from '../sim/simulation'
import type { LaneClosure, Sag, Vehicle } from '../sim/types'
import { makeCanvas, Scenery, SHADOW } from './scenery'
import type { View } from './scenery'

export interface RenderOptions { heatmap: boolean }

/** パネルなどで隠れる画面端の幅 [CSSピクセル] */
export interface Insets { top: number; right: number; bottom: number; left: number }

/** 実寸だと全体表示で車が見えないので、描画だけ大きくデフォルメする [m] */
const LANE_WIDTH = 8
const CAR_L = 6
const CAR_W = 3.4
const SHOULDER = 3
const MAX_SCALE = 30
const SAG_COLOR = '#f59e0b'
const CLOSURE_COLOR = '#dc2626'
const TAU = Math.PI * 2

/**
 * 画面は y が下向きなので、canvas の角度が増える向きがそのまま時計回りになる。
 * s=0（真上）は canvas の -90°。左側通行のため lane 0 を外側に置く。
 */
export class Renderer {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly layer = makeCanvas(1, 1)
  private readonly scenery = new Scenery()
  private readonly glow = glowSprite()
  private width = 0
  private height = 0
  private dpr = 1
  private courseLength = 0
  private scale = 1
  /** 画面中央に映すワールド座標 */
  private cx = 0
  private cy = 0
  private moved = false
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 }
  private cacheKey = ''

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D が使えません')
    this.canvas = canvas
    this.ctx = ctx
  }

  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.width = cssWidth
    this.height = cssHeight
    this.dpr = dpr
    for (const c of [this.canvas, this.layer.canvas]) {
      c.width = Math.max(1, Math.round(cssWidth * dpr))
      c.height = Math.max(1, Math.round(cssHeight * dpr))
    }
    this.cacheKey = ''
    if (this.moved) this.clampCamera()
    else this.fit()
  }

  /** 全体表示のとき、コースをパネルに隠れない領域へ収める */
  setInsets(insets: Insets): void {
    this.insets = insets
    if (!this.moved) this.fit()
  }

  fit(): void {
    this.moved = false
    if (!this.courseLength) return
    const { top, right, bottom, left } = this.insets
    this.scale = this.fitScale()
    this.cx = (right - left) / 2 / this.scale
    this.cy = (bottom - top) / 2 / this.scale
  }

  zoomAt(factor: number, x: number, y: number): void {
    if (!this.courseLength) return
    const min = this.fitScale() * 0.6
    const next = Math.min(Math.max(MAX_SCALE, min), Math.max(min, this.scale * factor))
    const k = 1 / this.scale - 1 / next
    this.cx += (x - this.width / 2) * k
    this.cy += (y - this.height / 2) * k
    this.scale = next
    this.moved = true
    this.clampCamera()
  }

  pan(dx: number, dy: number): void {
    if (!this.courseLength) return
    this.cx -= dx / this.scale
    this.cy -= dy / this.scale
    this.moved = true
    this.clampCamera()
  }

  render(sim: Simulation, options: RenderOptions): void {
    if (sim.courseLength !== this.courseLength) {
      this.courseLength = sim.courseLength
      this.scenery.layout(this.radius)
      this.fit()
    }
    if (!this.width || !this.height) return
    const view = this.view()
    const key = [this.scale, this.cx, this.cy, this.courseLength, sim.laneCount, JSON.stringify([sim.sags, sim.closure])].join()
    if (key !== this.cacheKey) {
      this.cacheKey = key
      this.drawStatic(view, sim)
    }
    const ctx = this.ctx
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.drawImage(this.layer.canvas, 0, 0)
    if (options.heatmap) this.drawHeat(view, sim)
    this.drawCars(view, sim)
  }

  private get radius(): number {
    return this.courseLength / TAU
  }

  /** 外側の標識が切れないよう、画面端に余白を残す */
  private fitScale(): number {
    const { top, right, bottom, left } = this.insets
    const half = Math.min(this.width - left - right, this.height - top - bottom) / 2
    return Math.max(half - 36, half * 0.5, 1) / (this.radius + LANE_WIDTH + SHOULDER)
  }

  /** 画面中央がコースの外へ離れすぎないようにする（内側の広場には自由に寄れる） */
  private clampCamera(): void {
    if (!this.courseLength) return
    const margin = (0.4 * Math.min(this.width, this.height)) / this.scale
    const dist = Math.hypot(this.cx, this.cy)
    const limit = this.radius + margin
    if (dist <= limit) return
    this.cx *= limit / dist
    this.cy *= limit / dist
  }

  private view(): View {
    const w = this.width / 2 / this.scale
    const h = this.height / 2 / this.scale
    return { scale: this.scale, left: this.cx - w, right: this.cx + w, top: this.cy - h, bottom: this.cy + h }
  }

  private worldTransform(ctx: CanvasRenderingContext2D, view: View): void {
    const k = this.scale * this.dpr
    ctx.setTransform(k, 0, 0, k, -view.left * k, -view.top * k)
  }

  private drawStatic(view: View, sim: Simulation): void {
    const { laneCount: lanes, sags, closure } = sim
    const ctx = this.layer.ctx
    this.worldTransform(ctx, view)
    this.scenery.draw(ctx, view)

    const R = this.radius
    const outer = R + LANE_WIDTH
    const inner = outer - lanes * LANE_WIDTH
    const [from, to] = arcRange(view)
    const px = 1 / this.scale
    const ring = (r: number, width: number, color: string) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.arc(0, 0, r, from, to)
      ctx.stroke()
    }
    const mid = (outer + inner) / 2
    const road = outer - inner
    ring(mid, road + 2 * SHOULDER + 3, '#d9d2bd') // 縁石
    ring(mid, road + 2 * SHOULDER, '#8d8f91') // 路肩
    ring(mid, road, '#55595f')
    const line = Math.max(0.5, px)
    ring(outer - 0.4, line, '#f5f5f0')
    ring(inner + 0.4, line, '#f5f5f0')
    for (let i = 1; i < lanes; i++) {
      const r = outer - i * LANE_WIDTH
      // 1周を整数個の破線に割り、継ぎ目とパン時の模様ずれを防ぐ
      const period = (TAU * r) / Math.round((TAU * r) / 16)
      ctx.setLineDash([period / 2, period / 2])
      ctx.lineDashOffset = (((from * r) % period) + period) % period
      ring(r, line, '#eceee8')
    }
    ctx.setLineDash([])
    for (const sag of sags) this.drawSag(ctx, sag, outer, inner)
    if (closure.enabled) this.drawClosure(ctx, closure, outer)
    this.drawPosts(ctx, view, outer)
    if (closure.enabled) this.drawInnerSign(ctx, view, closure.position, inner, '1車線規制', CLOSURE_COLOR)
    for (const sag of sags) {
      const text = `サグ部 -${Math.round(sag.drop * 100)}%`
      this.drawInnerSign(ctx, view, sag.position + sag.length / 2, inner, text, '#b45309')
    }
  }

  /** 両側の路肩を帯で示し、谷底（区間の中央）ほど路面を暗くして、くぼみに見せる */
  private drawSag(ctx: CanvasRenderingContext2D, sag: Sag, outer: number, inner: number): void {
    const start = sag.position / this.radius - Math.PI / 2
    const sweep = sag.length / this.radius
    const arc = (r: number, width: number, a: number, b: number, color: string) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.arc(0, 0, r, a, b)
      ctx.stroke()
    }
    const parts = 24
    for (let i = 0; i < parts; i++) {
      const depth = Math.sin(((i + 0.5) / parts) * Math.PI)
      const a = start + (sweep * i) / parts
      arc((outer + inner) / 2, outer - inner, a, a + sweep / parts, `rgba(15,20,35,${(0.45 * depth).toFixed(2)})`)
    }
    const band = Math.max(SHOULDER, 3 / this.scale)
    arc(outer + band / 2, band, start, start + sweep, SAG_COLOR)
    arc(inner - band / 2, band, start, start + sweep, SAG_COLOR)
  }

  /** 通行止めの車線を赤白の縞で塗り、手前の斜めの列と区間の両脇にコーンを並べる */
  private drawClosure(ctx: CanvasRenderingContext2D, closure: LaneClosure, outer: number): void {
    const r = outer - (closure.lane + 0.5) * LANE_WIDTH
    const start = closure.position / this.radius - Math.PI / 2
    const sweep = closure.length / this.radius
    const stripes = Math.round(closure.length / 5)
    ctx.lineWidth = LANE_WIDTH - 1
    for (let i = 0; i < stripes; i++) {
      ctx.strokeStyle = i % 2 ? '#f3f4f6' : CLOSURE_COLOR
      ctx.beginPath()
      ctx.arc(0, 0, r, start + (sweep * i) / stripes, start + (sweep * (i + 1)) / stripes)
      ctx.stroke()
    }
    const size = Math.max(0.9, 1.2 / this.scale)
    const cone = (angle: number, radius: number) => {
      for (const [k, color] of [[1.5, '#ffffff'], [1, '#f97316']] as const) {
        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(radius * Math.cos(angle), radius * Math.sin(angle), size * k, 0, TAU)
        ctx.fill()
      }
    }
    const half = LANE_WIDTH / 2
    for (let d = 0; d <= closure.length; d += 20) {
      const angle = start + d / this.radius
      cone(angle, r - half)
      cone(angle, r + half)
    }
    // 規制の始点へ向かって車線を斜めにふさぐ。右の車線ほど内側（右側）から閉じる
    const side = closure.lane === 0 ? 1 : -1
    const taper = MERGE_TAPER - 3
    for (let i = 0; i <= 4; i++) {
      cone(start - (taper * (1 - i / 4)) / this.radius, r + side * half * (1 - i / 2))
    }
  }

  /** 距離標識と重ならないよう、コースの内側に立てる */
  private drawInnerSign(ctx: CanvasRenderingContext2D, view: View, position: number, inner: number, text: string, color: string): void {
    const angle = position / this.radius - Math.PI / 2
    const r = inner - SHOULDER - 2
    this.drawSign(ctx, view, r * Math.cos(angle), r * Math.sin(angle), angle + Math.PI, text, color)
  }

  private drawPosts(ctx: CanvasRenderingContext2D, view: View, outer: number): void {
    const signs: { x: number; y: number; angle: number; text: string }[] = []
    ctx.strokeStyle = '#ffffff'
    for (let m = 0; m < this.courseLength; m += 100) {
      const angle = m / this.radius - Math.PI / 2
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      const major = m % 500 === 0
      ctx.lineWidth = Math.max(major ? 1.2 : 0.7, 1 / this.scale)
      ctx.beginPath()
      ctx.moveTo(c * outer, s * outer)
      const end = outer + SHOULDER + (major ? 4 : 1)
      ctx.lineTo(c * end, s * end)
      ctx.stroke()
      if (major) signs.push({ x: c * end, y: s * end, angle, text: `${m / 1000}km` })
    }
    for (const sign of signs) this.drawSign(ctx, view, sign.x, sign.y, sign.angle, sign.text, '#17683c')
  }

  /** ワールド座標 (x, y) から angle の向きへ離して標識を描く */
  private drawSign(ctx: CanvasRenderingContext2D, view: View, wx: number, wy: number, angle: number, text: string, color: string): void {
    // 文字はズームに関係なく読めるよう、画面座標で正立させて描く
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.font = 'bold 11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const w = ctx.measureText(text).width + 10
    const x = (wx - view.left) * this.scale + Math.cos(angle) * (w / 2 + 2)
    const y = (wy - view.top) * this.scale + Math.sin(angle) * 11
    ctx.fillStyle = color
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(x - w / 2, y - 8, w, 16, 4)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(text, x, y + 0.5)
  }

  private drawHeat(view: View, sim: Simulation): void {
    const ctx = this.ctx
    this.worldTransform(ctx, view)
    const width = sim.laneCount * LANE_WIDTH
    ctx.lineWidth = width
    const step = TAU / HEAT_SEGMENTS
    for (let i = 0; i < HEAT_SEGMENTS; i++) {
      const a = i * step - Math.PI / 2
      ctx.strokeStyle = heatColor(sim.heat[i])
      ctx.beginPath()
      ctx.arc(0, 0, this.radius + LANE_WIDTH - width / 2, a, a + step)
      ctx.stroke()
    }
  }

  private drawCars(view: View, sim: Simulation): void {
    const ctx = this.ctx
    const k = this.scale * this.dpr
    const simple = CAR_L * this.scale < 10
    const tails: { x: number; y: number }[] = []
    for (const car of sim.vehicles) {
      const pose = this.pose(sim, car)
      const margin = CAR_L * 2
      if (pose.x < view.left - margin || pose.x > view.right + margin) continue
      if (pose.y < view.top - margin || pose.y > view.bottom + margin) continue
      const cos = Math.cos(pose.heading)
      const sin = Math.sin(pose.heading)
      // 車体ローカル座標は +x が前、+y が進行方向右（＝コース内側）
      const place = (x: number, y: number) =>
        ctx.setTransform(cos * k, sin * k, -sin * k, cos * k, (x - view.left) * k, (y - view.top) * k)
      place(pose.x + SHADOW.x * 1.2, pose.y + SHADOW.y * 1.2)
      this.box(-CAR_L / 2, -CAR_W / 2, CAR_L, CAR_W, simple ? 0 : 1.1, 'rgba(10,15,20,0.35)')
      place(pose.x, pose.y)
      if (simple) {
        const edge = 0.5 / this.scale
        this.box(-CAR_L / 2, -CAR_W / 2, CAR_L, CAR_W, 0, car.color)
        ctx.strokeStyle = 'rgba(15,23,42,0.6)'
        ctx.lineWidth = edge
        ctx.strokeRect(-CAR_L / 2, -CAR_W / 2, CAR_L, CAR_W)
      } else {
        this.box(-CAR_L / 2, -CAR_W / 2, CAR_L, CAR_W, 1.1, car.color)
        this.box(-1.7, -1.35, 3.1, 2.7, 0.7, '#1e3a52') // 窓
        this.box(-1, -1.2, 1.7, 2.4, 0.4, car.color) // 屋根
        this.box(2.5, -1.4, 0.4, 0.7, 0.2, '#fffbe0')
        this.box(2.5, 0.7, 0.4, 0.7, 0.2, '#fffbe0')
      }
      if (car.braking) {
        const lamp = simple ? 1.4 : 0.7
        this.box(-CAR_L / 2, -CAR_W / 2, lamp, simple ? CAR_W : 1, 0, '#ff1f1f')
        if (!simple) this.box(-CAR_L / 2, CAR_W / 2 - 1, lamp, 1, 0, '#ff1f1f')
        // 後端は進行方向の逆側（ローカル -x）
        tails.push({ x: pose.x - cos * (CAR_L / 2), y: pose.y - sin * (CAR_L / 2) })
      }
    }
    // 光は他の車に隠れないよう最後にまとめて重ねる
    this.worldTransform(ctx, view)
    const r = Math.max(4, 5.5 / this.scale)
    for (const t of tails) ctx.drawImage(this.glow, t.x - r, t.y - r, r * 2, r * 2)
  }

  private pose(sim: Simulation, car: Vehicle): { x: number; y: number; heading: number } {
    const theta = sim.renderPosition(car) / this.radius
    const p = car.laneProgress
    const lane = car.fromLane + (car.lane - car.fromLane) * p * p * (3 - 2 * p)
    const r = this.radius + LANE_WIDTH / 2 - lane * LANE_WIDTH
    // 接線の向きは theta。追い越し側（内側）へ移るときは +y 側へ鼻先を振る
    const tilt = (car.lane - car.fromLane) * 0.6 * p * (1 - p)
    return { x: r * Math.sin(theta), y: -r * Math.cos(theta), heading: theta + tilt }
  }

  private box(x: number, y: number, w: number, h: number, radius: number, color: string): void {
    const ctx = this.ctx
    ctx.fillStyle = color
    if (!radius) {
      ctx.fillRect(x, y, w, h)
      return
    }
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, radius)
    ctx.fill()
  }
}

/** 画面に映り得る道路の角度範囲。中心が画面外なら四隅の張る角度に収まる */
function arcRange(view: View): [number, number] {
  if (view.left <= 0 && view.right >= 0 && view.top <= 0 && view.bottom >= 0) return [0, TAU]
  const base = Math.atan2(view.top + view.bottom, view.left + view.right)
  const diffs = [
    [view.left, view.top],
    [view.right, view.top],
    [view.left, view.bottom],
    [view.right, view.bottom],
  ].map(([x, y]) => {
    const d = Math.atan2(y, x) - base
    return Math.atan2(Math.sin(d), Math.cos(d))
  })
  return [base + Math.min(...diffs), base + Math.max(...diffs)]
}

/** 順調度 0.3以下=赤、0.6=黄、0.9以上=緑 */
function heatColor(value: number): string {
  const t = Math.min(1, Math.max(0, (value - 0.3) / 0.6))
  // 順調な区間は路面の色を残し、混むほど濃くして目立たせる
  return `hsla(${Math.round(t * 120)}, 95%, 50%, ${(0.45 - 0.27 * t).toFixed(2)})`
}

function glowSprite(): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(64, 64)
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,70,50,0.95)')
  gradient.addColorStop(0.3, 'rgba(255,20,20,0.65)')
  gradient.addColorStop(1, 'rgba(255,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  return canvas
}
