// 翻・符 → 基本点 → 支払い額。
// 「怒涛の戦」は親が存在しないため通常の点数表が使えず、自前で計算する。

export interface PaymentInput {
  han: number
  fu: number
  /** 役満の個数 (0 なら通常手) */
  yakuman: number
  isTsumo: boolean
  /** 'no-dealer': 怒涛の戦方式(親なし、全員子) / 'standard': 通常方式 */
  mode: 'no-dealer' | 'standard'
  /** standard のみ: 自分が親か */
  isDealer: boolean
  /** ツモ時に支払う子の人数 (和了済/飛びは支払わない。通常は3、standardで親が別枠なら子の数) */
  koPayers: number
  /** standard・自分が子のツモ時、親が支払うか (親が和了済なら false = ツモ損) */
  dealerPays: boolean
  kiriage: boolean
  /** 本場数 (省略時 0)。ツモは支払者1人につき100点、ロンは放銃者が300点を加算 */
  honba?: number
  /** 供託 (リーチ棒等) の点数 (省略時 0)。受け取り合計にのみ加算 */
  kyotaku?: number
}

/** ツモ和了の支払い内訳 */
export interface TsumoBreakdown {
  /** 子1人あたりの所定支払額。親ツモ・怒涛の戦は全支払者がここ (oya=0) */
  koEach: number
  /** 親の所定支払額。親が支払わない場合と親ツモ・怒涛の戦は 0 */
  oya: number
  /** 子の支払人数 */
  koPayers: number
  /** 親が別枠で支払うか */
  dealerPays: boolean
  /** 本場込みの子1人あたり支払額 (供託は含まない) */
  koEachWithBonus: number
  /** 本場込みの親の支払額 (供託は含まない) */
  oyaWithBonus: number
}

/** ロン和了の支払い内訳 */
export interface RonBreakdown {
  /** 放銃者の所定支払額 */
  from: number
  /** 本場込みの放銃者の支払額 (供託は含まない) */
  fromWithBonus: number
}

export interface Payment {
  /** 受け取り合計 (本場・供託を含まない所定額) */
  total: number
  /** 本場・供託による追加額の合計 */
  bonus: number
  /** 本場・供託を含む受け取り合計 */
  totalWithBonus: number
  /** 満貫等のラベル。通常手は '' */
  rank: string
  base: number
  /** ツモ和了時のみ */
  tsumo?: TsumoBreakdown
  /** ロン和了時のみ */
  ron?: RonBreakdown
}

const ceil100 = (x: number) => Math.ceil(x / 100) * 100

/** 基本点とランク名 */
export function basePoints(han: number, fu: number, yakuman: number, kiriage: boolean): { base: number; rank: string } {
  if (yakuman > 0) {
    return { base: 8000 * yakuman, rank: yakuman > 1 ? `${yakuman}倍役満` : '役満' }
  }
  if (han >= 13) return { base: 8000, rank: '数え役満' }
  if (han >= 11) return { base: 6000, rank: '三倍満' }
  if (han >= 8) return { base: 4000, rank: '倍満' }
  if (han >= 6) return { base: 3000, rank: '跳満' }
  const raw = fu * Math.pow(2, 2 + han)
  if (han >= 5 || raw > 2000) return { base: 2000, rank: '満貫' }
  if (kiriage && ((han === 4 && fu === 30) || (han === 3 && fu === 60))) {
    return { base: 2000, rank: '満貫' }
  }
  return { base: raw, rank: '' }
}

/**
 * 「＋N飜で満貫」のような次の点数帯までのヒント。
 * 満貫未満は満貫まで、満貫以上は次の帯 (跳満/倍満/三倍満/数え役満) まで。
 * 役満・数え役満は null。
 */
export function nextTierHint(han: number, fu: number, yakuman: number, kiriage: boolean): string | null {
  if (yakuman > 0) return null
  const current = basePoints(han, fu, 0, kiriage).rank
  if (current === '数え役満') return null
  for (let k = 1; han + k <= 13; k++) {
    const next = basePoints(han + k, fu, 0, kiriage).rank
    if (next !== '' && next !== current) return `＋${k}飜で${next}`
  }
  return null
}

/** ツモ和了の Payment を組み立てる。oya=0 は親の支払いなし (親ツモ・怒涛の戦・ツモ損) を表す */
function tsumoPayment(
  args: { koEach: number; oya: number; koPayers: number; rank: string; base: number },
  honba: number,
  kyotaku: number,
): Payment {
  const { koEach, oya, koPayers, rank, base } = args
  const perPayer = 100 * honba
  const payers = koPayers + (oya > 0 ? 1 : 0)
  const total = koEach * koPayers + oya
  const bonus = perPayer * payers + kyotaku
  return {
    total,
    bonus,
    totalWithBonus: total + bonus,
    rank,
    base,
    tsumo: {
      koEach,
      oya,
      koPayers,
      dealerPays: oya > 0,
      koEachWithBonus: koPayers >= 1 ? koEach + perPayer : koEach,
      oyaWithBonus: oya > 0 ? oya + perPayer : 0,
    },
  }
}

/** ロン和了の Payment を組み立てる */
function ronPayment(from: number, rank: string, base: number, honba: number, kyotaku: number): Payment {
  const bonus = 300 * honba + kyotaku
  return {
    total: from,
    bonus,
    totalWithBonus: from + bonus,
    rank,
    base,
    ron: { from, fromWithBonus: from + 300 * honba },
  }
}

export function calcPayment(p: PaymentInput): Payment {
  const { base, rank } = basePoints(p.han, p.fu, p.yakuman, p.kiriage)
  const honba = p.honba ?? 0
  const kyotaku = p.kyotaku ?? 0
  if (p.mode === 'no-dealer') {
    // 怒涛の戦: 親なし。ロンは子ロン相当、ツモは他家全員が子として支払い
    if (p.isTsumo) {
      const koEach = ceil100(base)
      return tsumoPayment({ koEach, oya: 0, koPayers: p.koPayers, rank, base }, honba, kyotaku)
    }
    return ronPayment(ceil100(base * 4), rank, base, honba, kyotaku)
  }
  // standard
  if (p.isDealer) {
    if (p.isTsumo) {
      // 親ツモは支払者全員が同額のため、子・親の区別なく koEach にまとめる
      const koEach = ceil100(base * 2)
      return tsumoPayment({ koEach, oya: 0, koPayers: p.koPayers, rank, base }, honba, kyotaku)
    }
    return ronPayment(ceil100(base * 6), rank, base, honba, kyotaku)
  }
  if (p.isTsumo) {
    const koEach = ceil100(base)
    const oya = p.dealerPays ? ceil100(base * 2) : 0
    return tsumoPayment({ koEach, oya, koPayers: p.koPayers, rank, base }, honba, kyotaku)
  }
  return ronPayment(ceil100(base * 4), rank, base, honba, kyotaku)
}

const comma = (n: number) => n.toLocaleString()

/** 子・親の支払額から申告表示を組み立てる (例: "700・1,300" / "2,000オール") */
function announce(koEach: number, oya: number, koPayers: number): string {
  if (oya > 0 && koPayers >= 1) return `${comma(koEach)}・${comma(oya)}`
  if (oya > 0) return comma(oya)
  if (koPayers >= 2) return `${comma(koEach)}オール`
  return comma(koEach)
}

/** 点数申告の表示 (所定額)。ツモ: "700・1,300" / "2,000オール"、ロン: "12,000" */
export function formatAnnounce(p: Payment): string {
  if (p.tsumo) return announce(p.tsumo.koEach, p.tsumo.oya, p.tsumo.koPayers)
  if (p.ron) return comma(p.ron.from)
  return comma(p.total)
}

/** 本場込みの支払額表示 (例: "は 3,100・6,100")。本場がなければ null */
export function formatWithBonusAnnounce(p: Payment): string | null {
  if (p.tsumo) {
    const t = p.tsumo
    if (t.koEachWithBonus === t.koEach && t.oyaWithBonus === t.oya) return null
    return `は ${announce(t.koEachWithBonus, t.oyaWithBonus, t.koPayers)}`
  }
  if (p.ron) {
    if (p.ron.fromWithBonus === p.ron.from) return null
    return `は ${comma(p.ron.fromWithBonus)}`
  }
  return null
}

/**
 * 合計の表示。
 * ツモ: "合計 12,000点" (本場・供託があれば "合計 12,000（+1,300）点")
 * ロン: 本場・供託があるときのみ "（+1,300）"、なければ null (申告額と重複するため)
 */
export function formatTotal(p: Payment): string | null {
  const bonus = p.bonus > 0 ? `（+${comma(p.bonus)}）` : ''
  if (p.tsumo) return `合計 ${comma(p.total)}${bonus}点`
  return bonus || null
}
