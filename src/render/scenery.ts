/** 箱庭風の背景。座標はすべてワールド [m]、原点はコース中心 */

export interface View {
  /** CSS px / m */
  scale: number
  left: number
  top: number
  right: number
  bottom: number
}

/** 影の向きを全体で揃えるとミニチュアらしく見える（高さ 1m あたりのずれ） */
export const SHADOW = { x: 0.55, y: 0.7 }

const SEED = 4649
const CELL = 40
const PATHS = 8
const GRASS_TILE = 200
const TAU = Math.PI * 2

interface Blob { x: number; y: number; r: number }
interface Building extends Blob { w: number; d: number; h: number; angle: number; roof: string }
interface Pond extends Blob { angle: number }

function rng(seed: number): () => number {
  let state = seed | 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const cellSeed = (ix: number, iy: number) => Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ SEED

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D が使えません')
  return { canvas, ctx }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.fill()
}

function grassTile(): HTMLCanvasElement {
  const size = 512
  const { canvas, ctx } = makeCanvas(size, size)
  const random = rng(SEED)
  ctx.fillStyle = '#86c655'
  ctx.fillRect(0, 0, size, size)
  const tones = ['#79bb4a', '#93d060', '#6fb246', '#9cd468']
  for (let i = 0; i < 700; i++) {
    const x = random() * size
    const y = random() * size
    const r = i < 80 ? 20 + random() * 40 : 2 + random() * 7
    ctx.globalAlpha = i < 80 ? 0.3 : 0.6
    // 端をまたぐ円は反対側にも描いて、タイルの継ぎ目を消す
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) circle(ctx, x + dx, y + dy, r, tones[i % tones.length])
    }
  }
  return canvas
}

/** 半径 80px の木を中心に描いた 256px のスプライト */
function treeSprite(dark: string, mid: string, light: string): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(256, 256)
  circle(ctx, 162, 171, 78, 'rgba(20,50,20,0.28)')
  const random = rng(SEED + dark.charCodeAt(2))
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU
    circle(ctx, 128 + Math.cos(a) * 52, 128 + Math.sin(a) * 52, 28 + random() * 8, dark)
  }
  circle(ctx, 128, 128, 62, dark)
  circle(ctx, 118, 117, 52, mid)
  circle(ctx, 106, 104, 28, light)
  return canvas
}

export class Scenery {
  private readonly grass = grassTile()
  private pattern: CanvasPattern | null = null
  private readonly trees = [
    treeSprite('#2f7a35', '#44953f', '#66b350'),
    treeSprite('#3d8a2e', '#5aa63a', '#82c34c'),
    treeSprite('#1f6345', '#2e7d52', '#479966'),
    treeSprite('#c9688c', '#e88bab', '#f8bdd0'),
  ]
  private radius = 0
  private plaza = 0
  private buildings: Building[] = []
  private ponds: Pond[] = []

  /** コース半径に合わせて配置を作り直す。固定シードなので同じ半径なら同じ景色になる */
  layout(radius: number): void {
    this.radius = radius
    this.plaza = radius * 0.3
    const random = rng(SEED)
    const sector = TAU / PATHS
    // 池は小道の間に置く
    this.ponds = [
      { ...polar(radius * 0.62, sector * 5.5), r: radius * 0.13, angle: 0.5 },
      { ...polar(radius + 150, sector * 1.3), r: 75, angle: -0.4 },
    ]
    this.buildings = []
    const roofs = ['#e2654f', '#4f8fd6', '#f0a63c', '#8a6fc0', '#d9d4c7', '#3fa796']
    const place = (count: number, min: number, max: number) => {
      for (let i = 0, placed = 0; i < count * 20 && placed < count; i++) {
        const dist = min + random() * (max - min)
        const a = random() * TAU
        const p = polar(dist, a)
        const w = 18 + random() * 18
        const d = 14 + random() * 10
        const r = Math.hypot(w, d) / 2
        const onPath = dist < radius && Math.abs(Math.sin((a * PATHS) / 2)) * (2 / PATHS) * dist < r + 6
        if (onPath || this.blocked(p.x, p.y, r + 6)) continue
        const roof = roofs[Math.floor(random() * roofs.length)]
        this.buildings.push({ ...p, r, w, d, h: 7 + random() * 12, angle: a, roof })
        placed++
      }
    }
    place(12, this.plaza + 30, radius - 50)
    place(28, radius + 40, radius + 260)
    this.buildings.sort((a, b) => a.y - b.y)
  }

  draw(ctx: CanvasRenderingContext2D, view: View): void {
    this.pattern ??= ctx.createPattern(this.grass, 'repeat')
    if (this.pattern) {
      const k = GRASS_TILE / this.grass.width
      this.pattern.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]))
      ctx.fillStyle = this.pattern
      ctx.fillRect(view.left, view.top, view.right - view.left, view.bottom - view.top)
    }
    this.drawPlaza(ctx)
    for (const p of this.ponds) if (visible(view, p, p.r * 1.3)) drawPond(ctx, p)
    this.drawTrees(ctx, view)
    for (const b of this.buildings) if (visible(view, b, b.r + b.h * 2)) drawBuilding(ctx, b)
  }

  private blocked(x: number, y: number, r: number): boolean {
    const dist = Math.hypot(x, y)
    // 3車線の内縁と外側の路肩・標識より外だけを使う
    if (dist > this.radius - 24 - r && dist < this.radius + 22 + r) return true
    if (dist < this.plaza + r) return true
    if (this.ponds.some((p) => Math.hypot(x - p.x, y - p.y) < p.r * 1.15 + r)) return true
    return this.buildings.some((b) => Math.hypot(x - b.x, y - b.y) < b.r + r)
  }

  private drawPlaza(ctx: CanvasRenderingContext2D): void {
    const P = this.plaza
    ctx.strokeStyle = '#d8c8a0'
    ctx.lineWidth = 9
    ctx.beginPath()
    for (let i = 0; i < PATHS; i++) {
      const end = polar(this.radius - 30, (i / PATHS) * TAU)
      ctx.moveTo(0, 0)
      ctx.lineTo(end.x, end.y)
    }
    ctx.stroke()
    circle(ctx, 0, 0, P, '#cbbd9b')
    circle(ctx, 0, 0, P - 5, '#e4d9bd')
    ctx.strokeStyle = 'rgba(150,130,95,0.35)'
    ctx.lineWidth = 1.2
    for (let r = P * 0.3; r < P - 8; r += 11) {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, TAU)
      ctx.stroke()
    }
    const random = rng(SEED + 1)
    const flowers = ['#e8506e', '#ffd23f', '#ffffff', '#b06ad9']
    for (let i = 0; i < PATHS; i++) {
      const bed = polar(P * 0.66, ((i + 0.5) / PATHS) * TAU)
      const r = P * 0.14
      circle(ctx, bed.x, bed.y, r, '#a98b62')
      circle(ctx, bed.x, bed.y, r * 0.84, '#5ca845')
      for (let j = 0; j < 36; j++) {
        const f = polar(Math.sqrt(random()) * r * 0.75, random() * TAU)
        circle(ctx, bed.x + f.x, bed.y + f.y, 1.6, flowers[(i + (j % 2)) % flowers.length])
      }
    }
    const F = P * 0.24
    circle(ctx, SHADOW.x * 5, SHADOW.y * 5, F, 'rgba(60,45,20,0.25)')
    circle(ctx, 0, 0, F, '#b9b2a4')
    circle(ctx, 0, 0, F * 0.86, '#5fc3e8')
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'
    for (const k of [0.68, 0.48]) {
      ctx.beginPath()
      ctx.arc(0, 0, F * k, 0, TAU)
      ctx.stroke()
    }
    circle(ctx, 0, 0, F * 0.26, '#d6d0c2')
    circle(ctx, 0, 0, F * 0.14, '#ffffff')
    for (let i = 0; i < 12; i++) {
      const d = polar(F * 0.38, (i / 12) * TAU)
      circle(ctx, d.x, d.y, F * 0.045, '#eafaff')
    }
  }

  /** 木は升目ごとの乱数で都度決める。どこまでパンしても途切れず、画面内だけ描けばよい */
  private drawTrees(ctx: CanvasRenderingContext2D, view: View): void {
    const sector = TAU / PATHS
    for (let iy = Math.floor(view.top / CELL) - 1; iy <= Math.floor(view.bottom / CELL) + 1; iy++) {
      for (let ix = Math.floor(view.left / CELL) - 1; ix <= Math.floor(view.right / CELL) + 1; ix++) {
        // 大きな升目で密度を変えて、林と開けた草地を作る
        const forest = rng(cellSeed(ix >> 2, iy >> 2))() < 0.28
        const random = rng(cellSeed(ix, iy))
        const count = forest ? 3 : random() < 0.22 ? 1 : 0
        for (let i = 0; i < count; i++) {
          const x = (ix + random()) * CELL
          const y = (iy + random()) * CELL
          const r = 6 + random() * 5
          const kind = random() < 0.05 ? 3 : Math.floor(random() * 3)
          const dist = Math.hypot(x, y)
          if (dist < this.radius) {
            const a = Math.atan2(x, -y)
            const off = a - Math.round(a / sector) * sector
            if (Math.abs(Math.sin(off)) * dist < r + 6) continue
          }
          if (this.blocked(x, y, r)) continue
          const size = (r / 80) * 256
          ctx.drawImage(this.trees[kind], x - size / 2, y - size / 2, size, size)
        }
      }
    }
  }
}

/** 真上を 0 として時計回りの角度 */
function polar(r: number, a: number): { x: number; y: number } {
  return { x: r * Math.sin(a), y: -r * Math.cos(a) }
}

function visible(view: View, p: { x: number; y: number }, r: number): boolean {
  return p.x + r > view.left && p.x - r < view.right && p.y + r > view.top && p.y - r < view.bottom
}

function drawPond(ctx: CanvasRenderingContext2D, p: Pond): void {
  const oval = (k: number, fill: string) => {
    ctx.fillStyle = fill
    ctx.beginPath()
    ctx.ellipse(p.x, p.y, p.r * k, p.r * k * 0.68, p.angle, 0, TAU)
    ctx.fill()
  }
  oval(1.12, '#d9cb99')
  oval(1, '#4bb0dc')
  oval(0.72, '#3d9fd0')
  circle(ctx, p.x - p.r * 0.3, p.y - p.r * 0.1, p.r * 0.06, 'rgba(255,255,255,0.7)')
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building): void {
  const box = (dx: number, dy: number, x: number, y: number, w: number, d: number, fill: string) => {
    ctx.save()
    ctx.translate(b.x + dx, b.y + dy)
    ctx.rotate(b.angle)
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, d)
    ctx.restore()
  }
  const all = (dx: number, dy: number, fill: string) => box(dx, dy, -b.w / 2, -b.d / 2, b.w, b.d, fill)
  for (let k = 0.25; k <= 1; k += 0.25) all(SHADOW.x * b.h * k, SHADOW.y * b.h * k, 'rgba(30,50,20,0.09)')
  // 壁は屋根をずらして重ねることで立体に見せる
  for (let k = 0; k < 4; k++) all(0, -k * 1.5, '#efe3c8')
  all(0, -6, b.roof)
  box(0, -6, -b.w / 2, 0, b.w, b.d / 2, 'rgba(0,0,0,0.18)')
  box(0, -6, -b.w / 2, -0.6, b.w, 1.2, 'rgba(255,255,255,0.55)')
}
