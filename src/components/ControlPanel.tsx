import { Undo2, X } from 'lucide-react'
import { withCourseLength, withLaneCount } from '../sim/config'
import { CAR_LENGTH } from '../sim/simulation'
import type { SimConfig, SimParams } from '../sim/types'
import { buttonClass, IconButton, panelClass, Section, Slider, Toggle } from './controls'
import { ClosureEditor } from './ClosureEditor'
import { GroupEditor } from './GroupEditor'
import { SagEditor } from './SagEditor'

interface Props {
  config: SimConfig
  heatmap: boolean
  onConfigChange: (config: SimConfig) => void
  onHeatmapChange: (heatmap: boolean) => void
  onRestoreDefaults: () => void
  onClose: () => void
}

type CarsKey = 'overtakeCars' | 'returnCars' | 'safeFrontCars' | 'safeRearCars'

const CAR_SLIDERS: { key: CarsKey; label: string; max: number }[] = [
  { key: 'overtakeCars', label: '追い越し開始距離 N', max: 10 },
  { key: 'returnCars', label: '復帰距離 M', max: 10 },
  { key: 'safeFrontCars', label: '前方の安全マージン', max: 6 },
  { key: 'safeRearCars', label: '後方の安全マージン', max: 6 },
]

const HEAT_LEGEND = [
  ['bg-green-500', '緑: 順調'],
  ['bg-yellow-400', '黄: 混雑'],
  ['bg-red-500', '赤: 渋滞'],
]

export function ControlPanel(props: Props) {
  const { config, onConfigChange } = props
  const { params } = config
  const setParams = (patch: Partial<SimParams>) => onConfigChange({ ...config, params: { ...params, ...patch } })

  return (
    <aside className={`${panelClass} absolute top-2 right-2 bottom-32 z-20 flex w-80 max-w-[calc(100vw-1rem)] flex-col xl:bottom-3 compact:inset-0 compact:w-full compact:max-w-none compact:rounded-none compact:border-0 compact:bg-slate-900/95`} aria-label="設定">
      <header className="flex items-center justify-between p-3 pb-2">
        <h2 className="text-base font-bold">設定</h2>
        <IconButton label="設定パネルを閉じる" onClick={props.onClose}>
          <X size={18} />
        </IconButton>
      </header>
      <div className="relative min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 pb-3">
        <GroupEditor groups={config.groups} onChange={(groups) => onConfigChange({ ...config, groups })} />

        <SagEditor params={params} onChange={setParams} />

        <ClosureEditor params={params} onChange={(closure) => setParams({ closure })} />

        <Section title="追い越しルール" note="前の遅い車に「安全車間距離 + N車身」以内まで近づくと追い越しを始めます。">
          {CAR_SLIDERS.map(({ key, label, max }) => (
            <Slider
              key={key}
              label={label}
              value={params[key]}
              min={0}
              max={max}
              display={`${params[key]} 車身（${(params[key] * CAR_LENGTH).toFixed(1)} m）`}
              onChange={(v) => setParams({ [key]: v })}
            />
          ))}
        </Section>

        <Section title="コース" note="変更すると配置をやり直します。">
          <Slider label="全長" value={params.courseLength} min={2000} max={5000} step={100} display={`${params.courseLength} m`} onChange={(courseLength) => setParams(withCourseLength(params, courseLength))} />
          <div className="flex gap-2" role="group" aria-label="車線数">
            {([2, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={params.laneCount === n}
                className={`${buttonClass} flex-1 aria-pressed:border-sky-300 aria-pressed:bg-sky-600`}
                onClick={() => setParams(withLaneCount(params, n))}
              >
                {n}車線
              </button>
            ))}
          </div>
        </Section>

        <Section title="揺らぎ">
          <Toggle label="ランダムブレーキ" checked={params.fluctuationEnabled} onChange={(fluctuationEnabled) => setParams({ fluctuationEnabled })} />
          <Slider
            label="強度"
            value={Math.round(params.fluctuationStrength * 100)}
            min={0}
            max={100}
            display={`${Math.round(params.fluctuationStrength * 100)}%`}
            onChange={(v) => setParams({ fluctuationStrength: v / 100 })}
          />
        </Section>

        <Section title="表示">
          <Toggle label="ヒートマップ" checked={props.heatmap} onChange={props.onHeatmapChange} />
          {props.heatmap && (
            <ul className="flex gap-3 text-[11px]">
              {HEAT_LEGEND.map(([color, label]) => (
                <li key={label} className="flex items-center gap-1">
                  <span className={`size-3 rounded-sm ${color}`} aria-hidden />
                  {label}
                </li>
              ))}
            </ul>
          )}
        </Section>

        <button type="button" className={`${buttonClass} w-full`} onClick={props.onRestoreDefaults}>
          <Undo2 size={16} aria-hidden />
          初期設定に戻す
        </button>
      </div>
    </aside>
  )
}
