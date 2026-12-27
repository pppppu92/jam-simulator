import { useEffect, useLayoutEffect, useRef } from 'react'
import type { PointerEvent } from 'react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import { Renderer } from '../render/Renderer'
import type { Insets } from '../render/Renderer'
import type { Simulation } from '../sim/simulation'
import { IconButton, panelClass } from './controls'

interface Props {
  sim: Simulation
  playing: boolean
  timeScale: number
  heatmap: boolean
  settingsOpen: boolean
  /** 約5Hzで呼ばれる。一時停止中も、設定変更を画面に反映するために呼ぶ */
  onSample: () => void
}

const STATS_INTERVAL_MS = 200
const ZOOM_STEP = 1.25

/** 各パネルの配置（App / ControlPanel のクラス）に合わせた、隠れる領域の見積もり */
function panelInsets(width: number, height: number, settingsOpen: boolean): Insets {
  if (width < 768) return { top: height * 0.45 + 12, right: 0, bottom: 104, left: 0 }
  const insets = { top: 8, right: settingsOpen ? 336 : 8, bottom: 104, left: 280 }
  // 両側を避けると小さくなりすぎる幅では、設定パネルとの重なりを許す
  if (width - insets.left - insets.right < 360) insets.right = 8
  return insets
}

export function SimulationCanvas(props: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<Renderer | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const propsRef = useRef(props)
  useLayoutEffect(() => {
    propsRef.current = props
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new Renderer(canvas)
    rendererRef.current = renderer
    let dpr = 0
    const resize = () => {
      dpr = window.devicePixelRatio || 1
      const { clientWidth: w, clientHeight: h } = canvas
      renderer.setInsets(panelInsets(w, h, propsRef.current.settingsOpen))
      renderer.resize(w, h, dpr)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)

    // React の onWheel は passive になりページスクロールを止められないので直接登録する
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
      const factor = Math.exp(-delta * (e.ctrlKey ? 0.01 : 0.0015))
      renderer.zoomAt(factor, e.clientX - rect.left, e.clientY - rect.top)
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })

    let frame = 0
    let last: number | null = null
    let lastSample = 0
    const loop = (now: number) => {
      const { sim, playing, timeScale, heatmap, onSample } = propsRef.current
      if (playing && last !== null) sim.advance((now - last) / 1000, timeScale)
      last = now
      // 別の解像度のディスプレイへ移したときは ResizeObserver が反応しない
      if ((window.devicePixelRatio || 1) !== dpr) resize()
      renderer.render(sim, { heatmap })
      if (now - lastSample >= STATS_INTERVAL_MS) {
        lastSample = now
        onSample()
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('wheel', onWheel)
      rendererRef.current = null
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    rendererRef.current?.setInsets(panelInsets(canvas.clientWidth, canvas.clientHeight, props.settingsOpen))
  }, [props.settingsOpen])

  const local = (e: PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const prev = pointers.current.get(e.pointerId)
    const renderer = rendererRef.current
    if (!prev || !renderer) return
    const next = local(e)
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1]
    pointers.current.set(e.pointerId, next)
    if (!other) {
      renderer.pan(next.x - prev.x, next.y - prev.y)
    } else if (pointers.current.size === 2) {
      // 中点の移動はパン、指の間隔の比はズームにする
      renderer.pan((next.x - prev.x) / 2, (next.y - prev.y) / 2)
      const before = Math.hypot(prev.x - other.x, prev.y - other.y)
      const after = Math.hypot(next.x - other.x, next.y - other.y)
      if (before > 0 && after > 0) {
        renderer.zoomAt(after / before, (next.x + other.x) / 2, (next.y + other.y) / 2)
      }
    }
  }

  const release = (e: PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId)
  }

  const zoomCenter = (factor: number) => {
    const canvas = canvasRef.current
    if (canvas) rendererRef.current?.zoomAt(factor, canvas.clientWidth / 2, canvas.clientHeight / 2)
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full cursor-grab touch-none select-none active:cursor-grabbing"
        aria-label="円形コースの走行状況。ドラッグで移動、ホイールやピンチで拡大縮小"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          pointers.current.set(e.pointerId, local(e))
        }}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      />
      <div className={`${panelClass} absolute right-2 bottom-32 flex flex-col gap-1 p-1 md:right-auto md:bottom-3 md:left-3 md:flex-row`}>
        <IconButton label="拡大" onClick={() => zoomCenter(ZOOM_STEP)}>
          <ZoomIn size={18} />
        </IconButton>
        <IconButton label="縮小" onClick={() => zoomCenter(1 / ZOOM_STEP)}>
          <ZoomOut size={18} />
        </IconButton>
        <IconButton label="全体表示" onClick={() => rendererRef.current?.fit()}>
          <Maximize size={18} />
        </IconButton>
      </div>
    </>
  )
}
