import type { ReactNode } from 'react'

export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300'
export const panelClass =
  'rounded-2xl border border-white/20 bg-slate-900/75 text-slate-100 shadow-xl backdrop-blur-md [color-scheme:dark]'
export const buttonClass = `inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2 text-xs font-semibold hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`

export function IconButton(props: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={buttonClass} aria-label={props.label} title={props.label} onClick={props.onClick}>
      {props.children}
    </button>
  )
}

export function Slider(props: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  display?: string
  onChange: (value: number) => void
}) {
  return (
    <label className="block text-xs">
      <span className="flex justify-between gap-2">
        <span>{props.label}</span>
        <span className="font-semibold tabular-nums">{props.display ?? props.value}</span>
      </span>
      <input
        type="range"
        className={`mt-1 w-full accent-sky-400 ${focusRing}`}
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  )
}

export function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      className={`flex items-center gap-2 rounded-full text-xs font-semibold ${focusRing}`}
      onClick={() => props.onChange(!props.checked)}
    >
      <span className={`flex h-5 w-9 shrink-0 rounded-full p-0.5 ${props.checked ? 'justify-end bg-sky-500' : 'justify-start bg-slate-600'}`}>
        <span className="size-4 rounded-full bg-white" />
      </span>
      {props.label}
    </button>
  )
}

export function Section(props: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-white/15 pt-3">
      <h3 className="text-sm font-bold">{props.title}</h3>
      {props.note && <p className="text-[11px] text-slate-300">{props.note}</p>}
      {props.children}
    </section>
  )
}
