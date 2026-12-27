export interface GroupConfig {
  id: number
  enabled: boolean
  /** 台数 0〜100 */
  count: number
  /** 目標速度 40〜140 km/h */
  speedKmh: number
  color: string
}

export interface SimParams {
  /** コース全長 [m] 2000〜5000 */
  courseLength: number
  laneCount: 2 | 3
  /** 追い越し開始距離 N [車身] */
  overtakeCars: number
  /** 走行車線への復帰距離 M [車身] */
  returnCars: number
  /** 車線変更先の前方安全マージン [車身] */
  safeFrontCars: number
  /** 車線変更先の後方安全マージン [車身] */
  safeRearCars: number
  /** ドライバーの揺らぎ（ランダムブレーキ） */
  fluctuationEnabled: boolean
  /** 揺らぎの強度 0〜1 */
  fluctuationStrength: number
}

export interface SimConfig {
  groups: GroupConfig[]
  params: SimParams
}

export interface Vehicle {
  id: number
  groupId: number
  color: string
  /** 車両中心の位置 [m] 0 <= s < courseLength */
  s: number
  /** 速度 [m/s] */
  v: number
  /** 加速度 [m/s^2] */
  a: number
  /** 目標速度 [m/s] */
  targetV: number
  /** 所属車線。0 = 走行車線（左）、大きいほど追い越し側（右）。車線変更中は変更先 */
  lane: number
  /** 車線変更の変更元。変更中でなければ lane と同じ */
  fromLane: number
  /** 車線変更の進捗 0〜1。1 = 完了 */
  laneProgress: number
  /** 次の車線変更が可能になるまでの残り時間 [s] */
  cooldown: number
  /** ランダムブレーキの残り時間 [s] */
  dawdle: number
  braking: boolean
  jammed: boolean
}

export interface SpeedSample {
  /** シミュレーション内時刻 [s] */
  t: number
  avgKmh: number
}

export interface SimStats {
  total: number
  avgKmh: number
  jammedCount: number
  /** 0〜1 */
  jammedRatio: number
  /** シミュレーション内の経過時間 [s] */
  elapsed: number
}
