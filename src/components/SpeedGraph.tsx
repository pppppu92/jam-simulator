import { useState } from 'react'
import type { PointerEvent } from 'react'
import { HISTORY_SECONDS } from '../sim/simulation'
import type { SpeedSample } from '../sim/types'
import { panelClass } from './controls'

const W = 236
const H = 110
const LEFT = 26
const RIGHT = W - 6
const TOP = 8
const BOTTOM = H - 16
const JAM_KMH = 40

export function SpeedGraph({ history, maxTargetKmh }: { history: SpeedSample[]; maxTargetKmh: number }) {
  // 時刻でなく「何秒前か」を持つと、データが流れてもカーソル位置とずれない
  const [hoverAgo, setHoverAgo] = useState<number | null>(null)
  const now = history.at(-1)?.t ?? 0
  // 目標速度を下げた直後は実測が上限を超えるので、実測も含めて決める
  const top = history.reduce((max, p) => Math.max(max, p.avgKmh), maxTargetKmh)
  const yMax = Math.max(JAM_KMH, Math.ceil(top / 20) * 20)
  const x = (t: number) => RIGHT - ((now - t) / HISTORY_SECONDS) * (RIGHT - LEFT)
  const y = (kmh: number) => BOTTOM - (kmh / yMax) * (BOTTOM - TOP)

  const hover =
    hoverAgo === null || history.length === 0
      ? null
      : history.reduce((best, p) =>
          Math.abs(now - p.t - hoverAgo) < Math.abs(now - best.t - hoverAgo) ? p : best,
        )

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    const ago = ((RIGHT - px) / (RIGHT - LEFT)) * HISTORY_SECONDS
    setHoverAgo(Math.min(HISTORY_SECONDS, Math.max(0, ago)))
  }

  return (
    <section className={`${panelClass} shrink-0 p-3`}>
      <h2 className="text-xs font-bold">平均速度（直近60秒）</h2>
      <p className="h-4 text-right text-[11px] text-slate-200 tabular-nums" aria-live="off">
        {hover && `${Math.round(now - hover.t)}秒前 / ${hover.avgKmh.toFixed(1)} km/h`}
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none fill-slate-300 text-[11px]"
        role="img"
        aria-label="直近60秒の平均速度の折れ線グラフ"
        onPointerMove={onPointerMove}
        onPointerDown={onPointerMove}
        onPointerLeave={() => setHoverAgo(null)}
      >
        {[0, yMax / 2, yMax].map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={RIGHT} y1={y(v)} y2={y(v)} className="stroke-white/15" />
            <text x={LEFT - 4} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        <line x1={LEFT} x2={RIGHT} y1={y(JAM_KMH)} y2={y(JAM_KMH)} className="stroke-slate-300" strokeDasharray="4 3" />
        <text x={LEFT + 3} y={y(JAM_KMH) + (yMax === JAM_KMH ? 12 : -3)}>渋滞の目安 40</text>
        <polyline
          points={history.map((p) => `${x(p.t)},${y(p.avgKmh)}`).join(' ')}
          fill="none"
          className="stroke-sky-400"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {hover && (
          <g>
            <line x1={x(hover.t)} x2={x(hover.t)} y1={TOP} y2={BOTTOM} className="stroke-white/70" />
            <circle cx={x(hover.t)} cy={y(hover.avgKmh)} r={3} className="fill-sky-400" />
          </g>
        )}
        <text x={LEFT} y={H - 3}>60秒前</text>
        <text x={RIGHT} y={H - 3} textAnchor="end">現在</text>
      </svg>
    </section>
  )
}
