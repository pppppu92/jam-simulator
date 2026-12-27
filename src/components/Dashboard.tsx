import { CircleCheck, OctagonAlert, TriangleAlert } from 'lucide-react'
import type { SimStats } from '../sim/types'
import { panelClass } from './controls'

function jamState(ratio: number) {
  if (ratio < 0.1) return { label: '順調', Icon: CircleCheck, color: 'text-emerald-300' }
  if (ratio < 0.35) return { label: '混雑', Icon: TriangleAlert, color: 'text-amber-300' }
  return { label: '渋滞', Icon: OctagonAlert, color: 'text-red-300' }
}

function formatElapsed(seconds: number): string {
  const s = Math.floor(seconds)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function Dashboard({ stats }: { stats: SimStats }) {
  const { label, Icon, color } = jamState(stats.jammedRatio)
  const rows = [
    ['総台数', `${stats.total} 台`],
    ['渋滞車両', `${stats.jammedCount} 台`],
    ['渋滞率', `${Math.round(stats.jammedRatio * 100)}%`],
    ['経過時間', formatElapsed(stats.elapsed)],
  ]
  return (
    <section className={`${panelClass} shrink-0 p-3`} aria-label="交通状況">
      <div className="flex items-center justify-between text-xs">
        <h2 className="font-bold">平均速度</h2>
        <span className={`flex items-center gap-1 font-bold ${color}`}>
          <Icon size={16} aria-hidden />
          {label}
        </span>
      </div>
      <p className="text-5xl font-black tabular-nums">
        {stats.avgKmh.toFixed(1)}
        <span className="ml-1 text-sm font-semibold text-slate-300">km/h</span>
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-2">
        {rows.map(([name, value]) => (
          <div key={name} className="rounded-lg bg-white/10 px-2 py-1">
            <dt className="text-[11px] text-slate-300">{name}</dt>
            <dd className="text-base font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[11px] text-slate-300">渋滞: 40km/h以下か、目標速度の50%以下</p>
    </section>
  )
}
