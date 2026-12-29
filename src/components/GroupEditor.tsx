import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  addGroup,
  maxCountFor,
  MAX_GROUPS,
  MAX_VEHICLES,
  removeGroup,
  SPEED_MAX_KMH,
  SPEED_MIN_KMH,
  totalVehicles,
  updateGroup,
} from '../sim/config'
import type { GroupConfig } from '../sim/types'
import { buttonClass, focusRing, IconButton, Section, Slider, Toggle } from './controls'

interface Props {
  groups: GroupConfig[]
  onChange: (groups: GroupConfig[]) => void
}

function CountInput({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  // 入力途中の空欄を許すため、確定するまでは文字列のまま持つ
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null && draft.trim() !== '') onCommit(Number(draft))
    setDraft(null)
  }
  return (
    <input
      type="number"
      aria-label={label}
      className={`w-16 rounded-lg border border-white/20 bg-slate-800 px-2 py-1 text-right text-xs compact:h-11 compact:text-base ${focusRing}`}
      min={0}
      max={MAX_VEHICLES}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
      }}
    />
  )
}

export function GroupEditor({ groups, onChange }: Props) {
  const total = totalVehicles(groups)
  return (
    <Section title="車両グループ">
      <p className="text-xs font-semibold" role="status">
        合計 {total} / {MAX_VEHICLES}台
        {total >= MAX_VEHICLES && (
          <span className="mt-1 block text-[11px] text-amber-300">
            上限に達しています。増やすには、他のグループの台数を減らすか無効にしてください。
          </span>
        )}
      </p>
      {groups.map((g, i) => {
        const name = `グループ${i + 1}`
        const patch = (p: Partial<Omit<GroupConfig, 'id'>>) => onChange(updateGroup(groups, g.id, p))
        return (
          <fieldset key={g.id} className="space-y-2 rounded-xl bg-white/10 p-2">
            <legend className="sr-only">{name}</legend>
            <div className="flex items-center gap-2">
              <Toggle label={name} checked={g.enabled} onChange={(enabled) => patch({ enabled })} />
              <input
                type="color"
                aria-label={`${name}の色`}
                className={`ml-auto h-8 w-10 cursor-pointer rounded bg-transparent ${focusRing}`}
                value={g.color}
                onChange={(e) => patch({ color: e.target.value })}
              />
              <IconButton label={`${name}を削除`} onClick={() => onChange(removeGroup(groups, g.id))}>
                <Trash2 size={16} />
              </IconButton>
            </div>
            <div className="flex items-end gap-2">
              <div className="min-w-0 grow">
                <Slider label="台数" value={g.count} min={0} max={MAX_VEHICLES} limit={g.enabled ? maxCountFor(groups, g.id) : MAX_VEHICLES} display={`${g.count} 台`} onChange={(count) => patch({ count })} />
              </div>
              <CountInput label={`${name}の台数`} value={g.count} onCommit={(count) => patch({ count })} />
            </div>
            <Slider
              label="目標速度"
              value={g.speedKmh}
              min={SPEED_MIN_KMH}
              max={SPEED_MAX_KMH}
              display={`${g.speedKmh} km/h`}
              onChange={(speedKmh) => patch({ speedKmh })}
            />
            <Toggle label="サグ部で速度が下がる" checked={g.slowsAtSag} onChange={(slowsAtSag) => patch({ slowsAtSag })} />
          </fieldset>
        )
      })}
      <button type="button" className={`${buttonClass} w-full`} disabled={groups.length >= MAX_GROUPS} onClick={() => onChange(addGroup(groups))}>
        <Plus size={16} aria-hidden />
        グループを追加
      </button>
      {groups.length >= MAX_GROUPS && <p className="text-[11px] text-slate-300">グループは最大{MAX_GROUPS}個です。</p>}
    </Section>
  )
}
