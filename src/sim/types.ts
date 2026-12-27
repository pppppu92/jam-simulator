export interface GroupConfig {
  id: number
  enabled: boolean
  /** 台数 0〜100 */
  count: number
  /** 目標速度 40〜140 km/h */
  speedKmh: number
  color: string
  /** サグ部で速度が下がるか */
  slowsAtSag: boolean
}

/** サグ部（下り坂から上り坂に変わり、気づかないうちに速度が落ちる区間） */
export interface Sag {
  id: number
  /** 始点 [m] 0 <= position < courseLength。ここから進行方向へ length 続く */
  position: number
  /** 区間長 [m] */
  length: number
  /** 速度低下の割合 0〜1 */
  drop: number
}

/** 1車線規制。区間内で1つの車線だけを通行止めにする */
export interface LaneClosure {
  enabled: boolean
  /** 始点 [m] 0 <= position < courseLength。ここから進行方向へ length 続く */
  position: number
  /** 区間長 [m] */
  length: number
  /** 通行止めにする車線（0 = 走行車線） */
  lane: number
  /** ファスナー合流。隣の車線の車が、合流する車へ1台ずつ交互に譲る */
  zipper: boolean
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
  sags: Sag[]
  closure: LaneClosure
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
  /** サグ部で速度が下がるか */
  slowsAtSag: boolean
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
  /** 規制の手前で、すでに1台に譲ったか（1台ずつ交互に合流するため） */
  yielded: boolean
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
