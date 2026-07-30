// 万能牌(オールマイティ)の置換全列挙と高目判定
import {
  YAKU_ID,
  YAKU_ROUND_WIND_BASE,
  YAKU_SEAT_WIND_BASE,
  calcBackend,
} from './backend'
import { calcPayment, type Payment } from './payment'
import type { RuleOptions } from './options'
import {
  EAST,
  NORTH,
  countByTile,
  doraFromIndicator,
  isUsableTile,
  tileName,
  tilesFor,
  type TileId,
  type TileInstance,
} from './tiles'
import { enumerateWaits, otafukuHan } from './waits'

export type MeldType = 'chi' | 'pon' | 'minkan' | 'ankan'

export interface MeldInput {
  type: MeldType
  tiles: TileInstance[] // chi/pon: 3枚, minkan/ankan: 4枚
}

export interface HandInput {
  /** 門前手牌 (万能牌・和了牌を除く)。副露なしなら12枚 */
  concealed: TileInstance[]
  melds: MeldInput[]
  winTile: TileInstance
  isTsumo: boolean
  seatWind: TileId // 28-31
  roundWind: TileId
  riichi: boolean
  doubleRiichi: boolean
  /** オープンリーチ (立直/W立直と併用。役表示を差し替えて+1翻する) */
  openRiichi?: boolean
  /** 振聴。お多福は「振聴なしで5面張以上」が条件なので、真ならお多福を付けない */
  furiten?: boolean
  ippatsu: boolean
  afterKan: boolean // 嶺上開花(ツモ) / 搶槓(ロン)
  lastTile: boolean // 海底/河底
  /** 配牌時和了 (天和・地和)。ツモのみ有効 */
  firstTake: boolean
  doraIndicators: TileInstance[]
  uraIndicators: TileInstance[]
  /** ツモ時に支払う子の人数 (和了済・飛びの家は除く) */
  koPayers: number
  /** standard・自分が子のツモ時、親が支払うか */
  dealerPays: boolean
}

export interface DoraDetail {
  omote: number
  ura: number
  aka: number
  /** 万能牌によるドラ (omote/ura に含まれる内数) */
  almighty: number
}

export interface Candidate {
  /** 万能牌をこの牌として解釈 */
  tile: TileId
  yakuman: number
  /** 合計翻 (ドラ込み) */
  han: number
  fu: number
  /** 役ID → 翻数 (ドラ 53/54/55 も含めて表示用に格納) */
  yaku: Record<number, number>
  dora: DoraDetail
  payment: Payment
  /** 高目判定に使った点数 */
  rankTotal: number
}

export interface CalcOutcome {
  ok: boolean
  error?: string
  best?: Candidate
  /** 和了形になる全候補 (高目順) */
  candidates: Candidate[]
  /** 和了形になるが役がない置換が存在したか */
  hadNoYaku: boolean
}

function fail(error: string): CalcOutcome {
  return { ok: false, error, candidates: [], hadNoYaku: false }
}

export function validateHand(input: HandInput, opts: RuleOptions): string | null {
  for (const m of input.melds) {
    const need = m.type === 'chi' || m.type === 'pon' ? 3 : 4
    if (m.tiles.length !== need) return '副露の牌数が不正です'
  }
  const expected = 12 - 3 * input.melds.length
  if (input.concealed.length !== expected) {
    return `手牌は${expected}枚必要です (現在${input.concealed.length}枚)`
  }
  // 実牌は各種4枚まで (万能牌の置換のみ5枚目になり得る)
  const all: TileInstance[] = [
    ...input.concealed,
    ...input.melds.flatMap((m) => m.tiles),
    input.winTile,
    ...input.doraIndicators,
    ...input.uraIndicators,
  ]
  const unusable = all.find((x) => !isUsableTile(x.t, opts.tileSet))
  if (unusable) return `${tileName(unusable.t)}はこのルールでは使用しません`
  const counts = countByTile(all.map((x) => x.t))
  for (const [t, c] of counts) {
    if (c > 4) return `${tileName(t)} が5枚以上あります`
  }
  const redCounts = new Map<string, number>()
  for (const x of all) {
    if (x.red) redCounts.set(String(x.t), (redCounts.get(String(x.t)) ?? 0) + 1)
  }
  for (const [, c] of redCounts) {
    if (c > 1) return '赤5は各色1枚までです'
  }
  return null
}

function countMatches(tiles: TileId[], doraList: TileId[]): number {
  let n = 0
  for (const t of tiles) for (const d of doraList) if (t === d) n++
  return n
}

/** riichi-rs に渡す風。共通役牌「役牌 北」のため一方のスロットを北に差し替えることがある */
interface WindSlots {
  seatWind: TileId
  roundWind: TileId
  /** 北が役牌として入っているスロット (エンジン任せで良い場合は null) */
  slot: 'jikaze' | 'bakaze' | null
  /** 差し替えで役を失った風 (足し戻す対象)。元からそのスロットが北なら null */
  displaced: TileId | null
  /**
   * 差し替えると雀頭符が変わるため、符だけ差し替えなしの呼び出しから取り直す必要があるか。
   * 連風牌 (自風=場風) が雀頭のときに立つ: 雀頭符4符には両スロットが要るが、
   * 北を役牌にするにはどちらか一方を明け渡すしかなく、1回の呼び出しでは両立できない。
   */
  recheckFu: boolean
}

/**
 * 共通役牌「役牌 北」の実現方法。
 *
 * riichi-rs には「北を常に役牌にする」オプションがないが、北は順子を作れないため
 * 和了形での枚数だけで役割が確定する (2枚=雀頭 / 3枚以上=刻子・槓子)。符は10符単位に
 * 丸めて返るため自前で+2符すると二重丸めで誤るので、風スロット (bakaze/jikaze) の一方を
 * 北に差し替えてエンジン自身に役牌として計算させる。エンジンが北を役として数えるため
 * 「役がない」判定も正しくなる。
 *
 * 差し替えるスロットの選び方 (どちらも副作用があるため):
 * - 枚数が2枚の風を退避させると役牌雀頭の+2符を失う → その風は退避させない
 *   (自風=場風のときは他方のスロットが役牌性を保つので制約なし)
 * - 枚数が3枚以上の風を退避させるとその風の役 (1翻) が消えるため後から足し戻すが、
 *   北が雀頭で役を生まない場合はエンジンが「役なし」と誤判定し得る → 可能なら避ける
 */
function northWindSlots(
  input: HandInput,
  opts: RuleOptions,
  finalCount: (t: TileId) => number,
): WindSlots {
  const plain: WindSlots = {
    seatWind: input.seatWind,
    roundWind: input.roundWind,
    slot: null,
    displaced: null,
    recheckFu: false,
  }
  if (!opts.northYakuhai) return plain
  // 自風が北ならエンジンが「自風 北」を付けるので任せる (自風役は無効化されない)
  if (input.seatWind === NORTH) return plain
  if (input.roundWind === NORTH) {
    // 場風が北の場合、場風役が有効ならエンジン任せでよい。
    // 無効 (roundWindYaku=false) だと「場風 北」まで一緒に消えて北が役牌でなくなるため、
    // 北スロットとして扱い、45 を無効化対象から外させる
    return opts.roundWindYaku
      ? plain
      : {
          seatWind: input.seatWind,
          roundWind: NORTH,
          slot: 'bakaze',
          displaced: null,
          recheckFu: false,
        }
  }
  if (finalCount(NORTH) < 2) return plain // 単騎の1枚などは役にも符にもならない

  const sameWind = input.seatWind === input.roundWind
  const seatCount = finalCount(input.seatWind)
  const roundCount = finalCount(input.roundWind)
  // 雀頭符を失うのは「その風が雀頭 (=2枚)」かつ「北が雀頭ではない」とき
  const northIsPair = finalCount(NORTH) === 2
  const jikazeLosesPairFu = !sameWind && !northIsPair && seatCount === 2
  const bakazeLosesPairFu = !sameWind && !northIsPair && roundCount === 2
  // 退避させるとその風の役 (刻子・槓子の1翻) が消えるか
  const jikazeLosesYaku = seatCount >= 3
  const bakazeLosesYaku = roundCount >= 3 && opts.roundWindYaku
  // riichi-rs は自風が東かどうかで天和/地和を選ぶため、配牌時和了では自風を動かせない
  const jikazeLocked = input.firstTake && input.isTsumo

  let slot: 'jikaze' | 'bakaze'
  if (jikazeLocked) slot = 'bakaze'
  else if (jikazeLosesPairFu) slot = 'bakaze'
  else if (bakazeLosesPairFu) slot = 'jikaze'
  else if (jikazeLosesYaku && !bakazeLosesYaku) slot = 'bakaze'
  else slot = 'jikaze'

  // 連風牌が雀頭のとき、どちらのスロットを譲っても雀頭符が4符→2符に落ちる
  const recheckFu = sameWind && seatCount === 2

  return slot === 'jikaze'
    ? { seatWind: NORTH, roundWind: input.roundWind, slot, displaced: input.seatWind, recheckFu }
    : { seatWind: input.seatWind, roundWind: NORTH, slot, displaced: input.roundWind, recheckFu }
}

/**
 * 風スロット差し替えの後始末。返り値は han に足す翻数。
 * - 北の刻子・槓子にエンジンが付けた「場風 北 / 自風 北」を「役牌 北」に付け替える
 *   (翻はエンジンが計上済みなので加算しない)
 * - 退避させた風が刻子・槓子だった場合、その役を復元して+1翻する
 */
function applyNorthYakuhai(
  yaku: Record<number, number>,
  opts: RuleOptions,
  wind: WindSlots,
  finalCount: (t: TileId) => number,
): number {
  if (wind.slot === null) return 0
  const base = wind.slot === 'jikaze' ? YAKU_SEAT_WIND_BASE : YAKU_ROUND_WIND_BASE
  const northId = base + (NORTH - EAST)
  if (yaku[northId] !== undefined) {
    yaku[YAKU_ID.northYakuhai] = yaku[northId]
    delete yaku[northId]
  }
  // 元からそのスロットが北なら退避させた風はない
  if (wind.displaced === null) return 0
  if (finalCount(wind.displaced) < 3) return 0
  if (wind.slot === 'bakaze' && !opts.roundWindYaku) return 0 // 場風役はもともと無効
  const displacedId = base + (wind.displaced - EAST)
  yaku[displacedId] = (yaku[displacedId] ?? 0) + 1
  return 1
}

/**
 * オープンリーチ。エンジンには通常の立直/W立直として渡し、結果の役だけ差し替えて+1翻する。
 * (riichi-rs は W立直を役ID 29・2翻として返し、立直 36 は併記しない)
 */
function applyOpenRiichi(yaku: Record<number, number>): number {
  if (yaku[YAKU_ID.doubleRiichi] !== undefined) {
    delete yaku[YAKU_ID.doubleRiichi]
    yaku[YAKU_ID.openDoubleRiichi] = 3
    return 1
  }
  if (yaku[YAKU_ID.riichi] !== undefined) {
    delete yaku[YAKU_ID.riichi]
    yaku[YAKU_ID.openRiichi] = 2
    return 1
  }
  return 0
}

export function calcAlmighty(input: HandInput, opts: RuleOptions): CalcOutcome {
  const err = validateHand(input, opts)
  if (err) return fail(err)

  const isDealer = opts.payment === 'standard' && input.seatWind === EAST
  const doraList = input.doraIndicators.map((x) => doraFromIndicator(x.t, opts.tileSet))
  // 裏ドラは立直・W立直のどちらでも乗る。UI は W立直のとき riichi=false /
  // doubleRiichi=true を渡すため、両方を見ないと W立直で裏ドラが落ちる
  const riichiDeclared = input.riichi || input.doubleRiichi
  const uraList = riichiDeclared
    ? input.uraIndicators.map((x) => doraFromIndicator(x.t, opts.tileSet))
    : []

  const realTiles: TileInstance[] = [
    ...input.concealed,
    ...input.melds.flatMap((m) => m.tiles),
    input.winTile,
  ]
  const realIds = realTiles.map((x) => x.t)
  const akaCount = realTiles.filter((x) => x.red).length
  const baseOmote = countMatches(realIds, doraList)
  const baseUra = countMatches(realIds, uraList)

  const handOnly = [
    ...input.concealed.map((x) => x.t),
    ...input.melds.flatMap((m) => m.tiles.map((x) => x.t)),
  ]
  const handCounts = countByTile(handOnly)
  const backendMelds = input.melds.map((m) => ({
    open: m.type !== 'ankan',
    tiles: m.tiles.map((x) => x.t),
  }))

  // お多福: 面張数は「万能牌をどの牌と見るか」に依らず手牌だけで決まるため、置換ループの外で1回だけ求める。
  // 配牌時和了 (天和・地和) は待ちが存在しないため対象外 (concealed も聴牌形ではない)。
  // 振聴のときは「振聴なしで5面張以上」の条件を満たさないため付かない。
  const otafuku = opts.otafuku && !input.firstTake && !input.furiten
    ? otafukuHan(
        enumerateWaits({
          concealedIds: input.concealed.map((x) => x.t),
          melds: backendMelds,
          tileSet: opts.tileSet,
        }).length,
      )
    : 0

  const candidates: Candidate[] = []
  let hadNoYaku = false

  for (const sub of tilesFor(opts.tileSet)) {
    const winTileId = input.winTile.t
    const winCount = handCounts.get(winTileId) ?? 0
    const subCount = handCounts.get(sub) ?? 0

    if (winCount >= 4) continue
    if (subCount >= 4) continue
    if (winTileId === sub && winCount >= 3) continue

    // 和了形14枚での枚数 (門前 + 置換牌 + 副露 + 和了牌)
    const finalCount = (t: TileId) =>
      (handCounts.get(t) ?? 0) + (sub === t ? 1 : 0) + (winTileId === t ? 1 : 0)
    const wind = northWindSlots(input, opts, finalCount)

    const concealedIds = input.concealed.map((x) => x.t).concat([sub]).sort((a, b) => a - b)
    const closed = input.isTsumo ? [...concealedIds, input.winTile.t] : concealedIds
    const backendBase = {
      closed,
      melds: backendMelds,
      ronTile: input.isTsumo ? null : input.winTile.t,
      disableRoundWindYaku: !opts.roundWindYaku,
      riichi: input.riichi || input.doubleRiichi,
      doubleRiichi: input.doubleRiichi,
      ippatsu: input.ippatsu,
      afterKan: input.afterKan,
      lastTile: input.lastTile,
      kuitan: opts.kuitan,
      doubleYakuman: opts.doubleYakuman,
      firstTake: input.firstTake && input.isTsumo,
    }
    const r = calcBackend({
      ...backendBase,
      seatWind: wind.seatWind,
      roundWind: wind.roundWind,
      northInRoundWindSlot: wind.slot === 'bakaze',
    })
    if (!r.agari) continue
    if (r.noYaku) {
      hadNoYaku = true
      continue
    }

    // 連風牌が雀頭のときは雀頭符4符に両スロットが要るため、符だけ差し替えなしで取り直す。
    // 差分は雀頭符だけ (面子符は風の種類に依らず、平和の否定はどちらの構成でも起きる)。
    // 北の刻子しか役がない手だと差し替えなしでは「役なし」で符が返らないため、
    // 海底/河底を立てて必ず役がある状態にする (海底/河底は符に影響しない)。
    let fu = r.fu
    if (wind.recheckFu) {
      const fuRef = calcBackend({
        ...backendBase,
        seatWind: input.seatWind,
        roundWind: input.roundWind,
        northInRoundWindSlot: false,
        lastTile: true,
      })
      if (fuRef.agari && !fuRef.noYaku) fu = fuRef.fu
    }

    const almightyOmote = opts.almightyDora === 'counted' ? countMatches([sub], doraList) : 0
    const almightyUra = opts.almightyDora === 'counted' ? countMatches([sub], uraList) : 0
    const omote = baseOmote + almightyOmote
    const ura = baseUra + almightyUra

    const isYakuman = r.yakuman > 0
    const doraHan = isYakuman ? 0 : omote + ura + akaCount

    const yaku: Record<number, number> = { ...r.yaku }
    // 風スロット差し替えの後始末 (北の役名付け替えと、退避させた風の役の復元)
    const windHan = isYakuman ? 0 : applyNorthYakuhai(yaku, opts, wind, finalCount)
    const openHan = input.openRiichi && !isYakuman ? applyOpenRiichi(yaku) : 0
    const otafukuHanForHand = isYakuman ? 0 : otafuku
    const han = r.han + doraHan + windHan + openHan + otafukuHanForHand

    if (!isYakuman) {
      if (omote > 0) yaku[YAKU_ID.dora] = omote
      if (ura > 0) yaku[YAKU_ID.uradora] = ura
      if (akaCount > 0) yaku[YAKU_ID.akadora] = akaCount
      if (otafukuHanForHand > 0) yaku[YAKU_ID.otafuku] = otafukuHanForHand
    }

    const payBase = {
      fu,
      yakuman: r.yakuman,
      isTsumo: input.isTsumo,
      mode: opts.payment,
      isDealer,
      koPayers: input.koPayers,
      dealerPays: input.dealerPays,
      kiriage: opts.kiriage,
    }
    const payment = calcPayment({ ...payBase, han })

    // 高目判定用の点数 (設定により懸賞役=ドラ・裏ドラを除いて評価)。
    // お多福は全候補で同値なので判定材料にならず、含めると全候補が数え役満で頭打ちになって
    // 高目が牌ID順の任意選択に退化するため常に除外する。
    let rankHan = han - otafukuHanForHand
    if (!isYakuman) {
      if (opts.rankingExcludesDora) rankHan = r.han + windHan + openHan
      else if (opts.rankingExcludesUra) rankHan = han - otafukuHanForHand - ura
    }
    const rankTotal = rankHan === han ? payment.total : calcPayment({ ...payBase, han: rankHan }).total

    candidates.push({ tile: sub, yakuman: r.yakuman, han, fu, yaku, dora: { omote, ura, aka: akaCount, almighty: almightyOmote + almightyUra }, payment, rankTotal })
  }

  candidates.sort(compareCandidates)

  if (candidates.length === 0) {
    return {
      ok: false,
      error: hadNoYaku
        ? '和了形にはなりますが役がありません'
        : 'どの置換でも和了形になりません',
      candidates: [],
      hadNoYaku,
    }
  }
  return { ok: true, best: candidates[0], candidates, hadNoYaku }
}

function compareCandidates(a: Candidate, b: Candidate): number {
  return (
    b.rankTotal - a.rankTotal ||
    b.payment.total - a.payment.total ||
    b.yakuman - a.yakuman ||
    b.han - a.han ||
    b.fu - a.fu ||
    a.tile - b.tile
  )
}

/**
 * 配牌時和了 (天和・地和) の高目判定。
 * 手牌13枚のうちどれを和了牌として扱うかで、国士無双十三面待ち・純正九蓮宝燈・
 * 四暗刻単騎などの上位役が変わるため、実牌の各牌種を和了牌として全列挙し、
 * 最も点数の高い解釈 (calcAlmighty の候補比較と同じ基準) を採用する。
 * ツモ限定 (天和・地和はツモでのみ成立する役のため、常に isTsumo=true・firstTake=true で計算)。
 */
export function calcAlmightyFirstTake(
  input: Omit<HandInput, 'winTile' | 'isTsumo' | 'firstTake'>,
  opts: RuleOptions,
): { outcome: CalcOutcome; winTile: TileInstance } {
  const tried = new Set<TileId>()
  let best: { outcome: CalcOutcome; winTile: TileInstance } | null = null
  let hadNoYaku = false

  for (const candidate of input.concealed) {
    if (tried.has(candidate.t)) continue
    tried.add(candidate.t)

    const rest = input.concealed.filter((x) => x !== candidate)
    const outcome = calcAlmighty(
      { ...input, concealed: rest, winTile: candidate, isTsumo: true, firstTake: true },
      opts,
    )
    if (outcome.hadNoYaku) hadNoYaku = true
    if (!outcome.ok) continue
    if (!best || compareCandidates(outcome.best!, best.outcome.best!) < 0) {
      best = { outcome, winTile: candidate }
    }
  }

  if (!best) {
    return {
      outcome: {
        ok: false,
        error: hadNoYaku ? '和了形にはなりますが役がありません' : 'どの牌でも和了形になりません',
        candidates: [],
        hadNoYaku,
      },
      winTile: input.concealed[input.concealed.length - 1],
    }
  }
  return best
}
