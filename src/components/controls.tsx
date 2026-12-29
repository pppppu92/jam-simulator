import { useEffect, useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'

export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300'
export const panelClass =
  'rounded-2xl border border-white/20 bg-slate-900/75 text-slate-100 shadow-xl backdrop-blur-md [color-scheme:dark]'
export const buttonClass = `inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-2 text-xs font-semibold hover:bg-white/20 compact:min-h-11 compact:min-w-11 compact:text-sm disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`

export function IconButton(props: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={buttonClass} aria-label={props.label} title={props.label} onClick={props.onClick}>
      {props.children}
    </button>
  )
}

const HOLD_DELAY_MS = 400
const HOLD_INTERVAL_MS = 80

/** 1刻みずつ増減するボタン。長押しで連続して動く */
function StepButton(props: { label: string; disabled: boolean; onStep: () => void; children: ReactNode }) {
  const timer = useRef<number | undefined>(undefined)
  const held = useRef(false)
  // 長押し中は値が変わり続けるので、常に最新の props で動かす
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })

  const stop = () => window.clearTimeout(timer.current)
  useEffect(() => stop, [])

  const repeat = () => {
    if (latest.current.disabled) return
    held.current = true
    latest.current.onStep()
    timer.current = window.setTimeout(repeat, HOLD_INTERVAL_MS)
  }

  return (
    <button
      type="button"
      className={`${buttonClass} shrink-0 touch-manipulation select-none`}
      aria-label={props.label}
      disabled={props.disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        stop()
        held.current = false
        timer.current = window.setTimeout(repeat, HOLD_DELAY_MS)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => {
        // 長押しを離したときの click で、余分に1つ進めない
        if (held.current) held.current = false
        else props.onStep()
      }}
    >
      {props.children}
    </button>
  )
}

export function Slider(props: {
  label: string
  value: number
  min: number
  max: number
  /** 目盛りの上限とは別に、いま設定できる上限があるとき */
  limit?: number
  step?: number
  display?: string
  onChange: (value: number) => void
}) {
  const { label, value, min, max, limit = max, step = 1, display = value, onChange } = props
  const move = (delta: number) => onChange(Math.min(limit, Math.max(min, value + delta)))
  return (
    <div className="text-xs compact:text-sm">
      <div className="flex justify-between gap-2">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{display}</span>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <StepButton label={`${label}を減らす`} disabled={value <= min} onStep={() => move(-step)}>
          <Minus size={16} aria-hidden />
        </StepButton>
        <input
          type="range"
          aria-label={label}
          aria-valuetext={String(display)}
          className={`min-w-0 grow accent-sky-400 compact:h-11 ${focusRing}`}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <StepButton label={`${label}を増やす`} disabled={value >= limit} onStep={() => move(step)}>
          <Plus size={16} aria-hidden />
        </StepButton>
      </div>
    </div>
  )
}

export function Toggle(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      className={`flex items-center gap-2 rounded-full text-xs font-semibold compact:min-h-11 compact:text-sm ${focusRing}`}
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
      <h3 className="text-sm font-bold compact:text-base">{props.title}</h3>
      {props.note && <p className="text-[11px] text-slate-300 compact:text-xs">{props.note}</p>}
      {props.children}
    </section>
  )
}
