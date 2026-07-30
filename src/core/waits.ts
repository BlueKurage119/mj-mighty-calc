// 万能牌ルールの待ち牌列挙。
//
// 万能牌の正体は和了前には確定していないため、待ち (面張) は「万能牌を各牌に置換した
// ときの待ちの和集合」になる。この値は和了牌にも置換候補にも依らず手牌だけで決まるので、
// 点数計算 (お多福) と聴牌分析・何切る分析で同じ関数を共有する。
import { calcHairi } from './backend'
import { countByTile, tilesFor, type TileId, type TileSet } from './tiles'

export interface WaitQuery {
  /** 万能牌・和了牌を除いた門前の実牌ID */
  concealedIds: TileId[]
  melds: { open: boolean; tiles: TileId[] }[]
  tileSet: TileSet
}

/** 待ち列挙は入力から一意に決まるためメモ化する (同一手牌を待ちごとに何度も評価するため) */
const waitCache = new Map<string, TileId[]>()
const WAIT_CACHE_MAX = 2000

function cacheKey(q: WaitQuery): string {
  return JSON.stringify([
    [...q.concealedIds].sort((a, b) => a - b),
    q.melds
      .map((m) => `${m.open ? 'o' : 'c'}:${[...m.tiles].sort((a, b) => a - b).join('.')}`)
      .sort()
      .join('|'),
    q.tileSet,
  ])
}

/**
 * 手牌 (12-3×副露 枚) + 万能牌 の待ち牌一覧。
 * calcAlmighty と同じ制約を適用する: 実牌は各種4枚までなので、既に4枚見えている牌には
 * 置換できず、待ちにもならない (置換牌と和了牌が同一で既に3枚ある場合も5枚目になるため除く)。
 */
export function enumerateWaits(q: WaitQuery): TileId[] {
  const key = cacheKey(q)
  const hit = waitCache.get(key)
  if (hit) return [...hit] // 呼び出し側が Set に詰め替えたり書き換えてもキャッシュを壊さないよう複製を返す

  const counts = countByTile([...q.concealedIds, ...q.melds.flatMap((m) => m.tiles)])
  const set = new Set<TileId>()
  for (const sub of tilesFor(q.tileSet)) {
    if ((counts.get(sub) ?? 0) >= 4) continue
    const h = calcHairi([...q.concealedIds, sub].sort((a, b) => a - b), q.melds)
    if (!h || h.now !== 0) continue
    for (const w of h.waits) {
      const wc = counts.get(w) ?? 0
      if (wc >= 4) continue
      if (w === sub && wc >= 3) continue
      set.add(w)
    }
  }
  const waits = [...set].sort((a, b) => a - b)

  if (waitCache.size >= WAIT_CACHE_MAX) {
    const oldest = waitCache.keys().next().value
    if (oldest !== undefined) waitCache.delete(oldest)
  }
  waitCache.set(key, waits)
  return [...waits]
}

/** お多福の翻数: 5面張で1飜、以降1種につき+1飜。最大13飜 */
export function otafukuHan(waitKinds: number): number {
  if (waitKinds < 5) return 0
  return Math.min(waitKinds - 4, 13)
}
