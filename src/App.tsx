import { useCallback, useEffect, useState } from 'react'
import { Pause, Play, RotateCcw, Settings } from 'lucide-react'
import { ControlPanel } from './components/ControlPanel'
import { buttonClass, focusRing, IconButton, panelClass } from './components/controls'
import { Dashboard } from './components/Dashboard'
import { SimulationCanvas } from './components/SimulationCanvas'
import { SpeedGraph } from './components/SpeedGraph'
import { DEFAULT_CONFIG } from './sim/config'
import { Simulation } from './sim/simulation'

/** index.css の compact と同じ条件 */
const COMPACT_QUERY = '(width < 768px) or (height < 480px)'
const SPEED_PRESETS = [1, 2, 5, 10]

export default function App() {
  const [sim] = useState(() => new Simulation(DEFAULT_CONFIG))
  const [config, setConfig] = useState(DEFAULT_CONFIG)
  const [playing, setPlaying] = useState(true)
  const [timeScale, setTimeScale] = useState(1)
  const [heatmap, setHeatmap] = useState(true)
  const [panelOpen, setPanelOpen] = useState(() => !window.matchMedia(COMPACT_QUERY).matches)
  const [snapshot, setSnapshot] = useState(() => ({ stats: sim.stats(), history: sim.history.slice() }))

  useEffect(() => {
    sim.setConfig(config)
  }, [sim, config])

  // history はエンジンが書き換える配列なのでコピーを渡す
  const sample = useCallback(() => {
    setSnapshot({ stats: sim.stats(), history: sim.history.slice() })
  }, [sim])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return
      // 操作部品にフォーカスがあるときは、その部品本来の動作を優先する
      if (e.target instanceof Element && e.target.closest('input, button, select, textarea, a, [contenteditable]')) return
      e.preventDefault()
      setPlaying((p) => !p)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const maxTargetKmh = Math.max(0, ...config.groups.filter((g) => g.enabled).map((g) => g.speedKmh))

  return (
    <main className="relative h-full w-full overflow-clip bg-green-700 font-sans">
      <h1 className="sr-only">渋滞シミュレーター</h1>
      <SimulationCanvas sim={sim} playing={playing} timeScale={timeScale} heatmap={heatmap} settingsOpen={panelOpen} onSample={sample} />

      <div className="absolute top-2 left-2 flex max-h-[45dvh] w-[260px] flex-col gap-2 overflow-y-auto md:top-3 md:left-3 md:max-h-[calc(100dvh-9rem)]">
        <Dashboard stats={snapshot.stats} />
        <SpeedGraph history={snapshot.history} maxTargetKmh={maxTargetKmh} />
      </div>

      {panelOpen ? (
        <ControlPanel
          config={config}
          heatmap={heatmap}
          onConfigChange={setConfig}
          onHeatmapChange={setHeatmap}
          onRestoreDefaults={() => {
            setConfig(DEFAULT_CONFIG)
            setHeatmap(true)
          }}
          onClose={() => setPanelOpen(false)}
        />
      ) : (
        <div className={`${panelClass} absolute top-2 right-2 p-1`}>
          <IconButton label="設定パネルを開く" onClick={() => setPanelOpen(true)}>
            <Settings size={20} />
          </IconButton>
        </div>
      )}

      <div className={`${panelClass} absolute bottom-2 left-1/2 z-10 w-[min(26rem,calc(100vw-1rem))] -translate-x-1/2 space-y-2 p-2 md:bottom-3`} role="group" aria-label="再生コントロール">
        <div className="flex items-center justify-center gap-1.5">
          <IconButton label={playing ? '一時停止' : '再生'} onClick={() => setPlaying(!playing)}>
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </IconButton>
          <IconButton label="リセット" onClick={() => { sim.reset(); sample() }}>
            <RotateCcw size={18} />
          </IconButton>
          {SPEED_PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={timeScale === n}
              className={`${buttonClass} flex-1 aria-pressed:border-sky-300 aria-pressed:bg-sky-600`}
              onClick={() => setTimeScale(n)}
            >
              {n}x
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 px-1 text-xs">
          <span className="shrink-0">倍率</span>
          <input type="range" className={`grow accent-sky-400 ${focusRing}`} min={1} max={10} value={timeScale} onChange={(e) => setTimeScale(Number(e.target.value))} />
          <span className="w-8 text-right font-semibold tabular-nums">{timeScale}x</span>
        </label>
      </div>
    </main>
  )
}
