import { CLOSURE_LENGTH_MAX, CLOSURE_LENGTH_MIN } from '../sim/config'
import type { LaneClosure, SimParams } from '../sim/types'
import { buttonClass, Section, Slider, Toggle } from './controls'

interface Props {
  params: SimParams
  onChange: (closure: LaneClosure) => void
}

export function ClosureEditor({ params, onChange }: Props) {
  const { closure, courseLength, laneCount } = params
  const patch = (p: Partial<LaneClosure>) => onChange({ ...closure, ...p })
  const laneNames = laneCount === 2 ? ['走行車線', '追い越し車線'] : ['走行車線', '中央', '追い越し車線']
  return (
    <Section title="1車線規制" note="区間内の1車線を通行止めにします。車は手前で隣の車線へ合流します。">
      <Toggle label="規制する" checked={closure.enabled} onChange={(enabled) => patch({ enabled })} />
      {closure.enabled && (
        <>
          <div className="flex gap-1.5" role="group" aria-label="規制する車線">
            {laneNames.map((name, lane) => (
              <button
                key={name}
                type="button"
                aria-pressed={closure.lane === lane}
                className={`${buttonClass} flex-1 whitespace-nowrap aria-pressed:border-sky-300 aria-pressed:bg-sky-600`}
                onClick={() => patch({ lane })}
              >
                {name}
              </button>
            ))}
          </div>
          <Slider
            label="始点"
            value={closure.position}
            min={0}
            max={courseLength - 10}
            step={10}
            display={`${(closure.position / 1000).toFixed(2)} km`}
            onChange={(position) => patch({ position })}
          />
          <Slider
            label="長さ"
            value={closure.length}
            min={CLOSURE_LENGTH_MIN}
            max={CLOSURE_LENGTH_MAX}
            step={50}
            display={`${closure.length} m`}
            onChange={(length) => patch({ length })}
          />
          <Toggle label="ファスナー合流" checked={closure.zipper} onChange={(zipper) => patch({ zipper })} />
          <p className="text-[11px] text-slate-300">
            {closure.zipper
              ? '隣の車線の車が1台ずつ交互に譲ります。'
              : '隣の車線の車は譲りません。合流する車は、自分で隙間を見つけて入ります。'}
          </p>
        </>
      )}
    </Section>
  )
}
