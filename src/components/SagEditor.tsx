import { Plus, Trash2 } from 'lucide-react'
import {
  addSag,
  MAX_SAGS,
  removeSag,
  SAG_DROP_MAX,
  SAG_DROP_MIN,
  SAG_LENGTH_MAX,
  SAG_LENGTH_MIN,
  updateSag,
} from '../sim/config'
import type { SimParams } from '../sim/types'
import { buttonClass, IconButton, Section, Slider } from './controls'

interface Props {
  params: SimParams
  onChange: (params: SimParams) => void
}

export function SagEditor({ params, onChange }: Props) {
  const { sags, courseLength } = params
  return (
    <Section
      title="サグ部"
      note="下り坂から上り坂に変わり、気づかないうちに速度が落ちる区間です。影響を受けるかは、車両グループごとに選べます。"
    >
      {sags.map((sag, i) => {
        const name = `サグ部${i + 1}`
        return (
          <fieldset key={sag.id} className="space-y-2 rounded-xl bg-white/10 p-2">
            <legend className="sr-only">{name}</legend>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">{name}</span>
              <IconButton label={`${name}を削除`} onClick={() => onChange(removeSag(params, sag.id))}>
                <Trash2 size={16} />
              </IconButton>
            </div>
            <Slider
              label="始点"
              value={sag.position}
              min={0}
              max={courseLength - 10}
              step={10}
              display={`${(sag.position / 1000).toFixed(2)} km`}
              onChange={(position) => onChange(updateSag(params, sag.id, { position }))}
            />
            <Slider
              label="長さ"
              value={sag.length}
              min={SAG_LENGTH_MIN}
              max={SAG_LENGTH_MAX}
              step={50}
              display={`${sag.length} m`}
              onChange={(length) => onChange(updateSag(params, sag.id, { length }))}
            />
            <Slider
              label="速度の低下"
              value={Math.round(sag.drop * 100)}
              min={SAG_DROP_MIN * 100}
              max={SAG_DROP_MAX * 100}
              step={5}
              display={`-${Math.round(sag.drop * 100)}%`}
              onChange={(v) => onChange(updateSag(params, sag.id, { drop: v / 100 }))}
            />
          </fieldset>
        )
      })}
      <button type="button" className={`${buttonClass} w-full`} disabled={sags.length >= MAX_SAGS} onClick={() => onChange(addSag(params))}>
        <Plus size={16} aria-hidden />
        サグ部を設置
      </button>
      {sags.length >= MAX_SAGS && <p className="text-[11px] text-slate-300">サグ部は最大{MAX_SAGS}か所です。</p>}
    </Section>
  )
}
