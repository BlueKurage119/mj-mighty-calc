// 牌ID: riichi-rs-bundlers と同じエンコーディング
// 1-9: 萬子, 10-18: 筒子, 19-27: 索子, 28-31: 東南西北, 32-34: 白發中
export type TileId = number

export interface TileInstance {
  t: TileId
  red?: boolean // 赤5
}

export const EAST = 28
export const SOUTH = 29
export const WEST = 30
export const NORTH = 31
export const HAKU = 32
export const HATSU = 33
export const CHUN = 34

export const ALL_TILES: TileId[] = Array.from({ length: 34 }, (_, i) => i + 1)

/** 風牌 東南西北 */
export const WINDS: TileId[] = [EAST, SOUTH, WEST, NORTH]

/** 使用する牌の種類。'sanma' は三人麻雀 (二〜八萬を抜く) */
export type TileSet = 'all' | 'sanma'

/** 三人麻雀の使用牌 (二萬〜八萬を除く31種) */
export const SANMA_TILES: TileId[] = ALL_TILES.filter((t) => t < 2 || t > 8)

/** そのルールで使用する牌か */
export function isUsableTile(t: TileId, set: TileSet): boolean {
  return set === 'all' || t < 2 || t > 8
}

/** 万能牌の置換先・待ち牌の候補となる牌一覧 */
export function tilesFor(set: TileSet): TileId[] {
  return set === 'sanma' ? SANMA_TILES : ALL_TILES
}

export function isHonor(t: TileId): boolean {
  return t >= 28
}

export function isWind(t: TileId): boolean {
  return t >= 28 && t <= 31
}

/** 数牌なら 1-9、字牌なら 0 */
export function numOf(t: TileId): number {
  return isHonor(t) ? 0 : ((t - 1) % 9) + 1
}

/** 'm' | 'p' | 's' | 'z' */
export function suitOf(t: TileId): 'm' | 'p' | 's' | 'z' {
  if (t <= 9) return 'm'
  if (t <= 18) return 'p'
  if (t <= 27) return 's'
  return 'z'
}

export function isFive(t: TileId): boolean {
  return numOf(t) === 5
}

/**
 * ドラ表示牌 → ドラ牌。
 * 三人麻雀は萬子が一萬・九萬のみのため、萬子は一萬⇔九萬で循環する。
 */
export function doraFromIndicator(ind: TileId, set: TileSet = 'all'): TileId {
  if (ind <= 27) {
    const n = numOf(ind)
    if (set === 'sanma' && suitOf(ind) === 'm') return n === 9 ? 1 : 9
    return n === 9 ? ind - 8 : ind + 1
  }
  if (isWind(ind)) return ind === NORTH ? EAST : ind + 1
  return ind === CHUN ? HAKU : ind + 1
}

const HONOR_NAMES = ['東', '南', '西', '北', '白', '發', '中']
const NUM_KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const SUIT_NAMES = { m: '萬', p: '筒', s: '索' } as const

/** 表示名 (例: 五萬 / 東 / 赤五筒) */
export function tileName(inst: TileInstance | TileId): string {
  const t = typeof inst === 'number' ? inst : inst.t
  const red = typeof inst === 'number' ? false : !!inst.red
  if (isHonor(t)) return HONOR_NAMES[t - 28]
  const base = `${NUM_KANJI[numOf(t) - 1]}${SUIT_NAMES[suitOf(t) as 'm' | 'p' | 's']}`
  return red ? `赤${base}` : base
}

/** 短縮表記 (例: 5m / 0p(赤) / E) */
export function tileShort(inst: TileInstance | TileId): string {
  const t = typeof inst === 'number' ? inst : inst.t
  const red = typeof inst === 'number' ? false : !!inst.red
  if (isHonor(t)) return 'ESWNPFC'[t - 28]
  return `${red ? 0 : numOf(t)}${suitOf(t)}`
}

/** 種類ごとの枚数を数える */
export function countByTile(tiles: TileId[]): Map<TileId, number> {
  const m = new Map<TileId, number>()
  for (const t of tiles) m.set(t, (m.get(t) ?? 0) + 1)
  return m
}

/** 理牌用の比較: 牌ID昇順、同牌は通常→赤の順 */
export function compareTiles(a: TileInstance, b: TileInstance): number {
  return a.t - b.t || Number(a.red ?? false) - Number(b.red ?? false)
}
