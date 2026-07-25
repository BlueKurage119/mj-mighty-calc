import { describe, expect, it } from 'vitest'
import {
  basePoints,
  calcPayment,
  formatAnnounce,
  formatTotal,
  formatWithBonusAnnounce,
  nextTierHint,
} from '../src/core/payment'

const base = {
  yakuman: 0,
  isTsumo: false,
  isDealer: false,
  koPayers: 3,
  dealerPays: true,
  kiriage: false,
}

describe('basePoints', () => {
  it('通常手', () => {
    expect(basePoints(1, 40, 0, false).base).toBe(320)
    expect(basePoints(4, 30, 0, false)).toEqual({ base: 1920, rank: '' }) // 切り上げ満貫なし
    expect(basePoints(4, 40, 0, false)).toEqual({ base: 2000, rank: '満貫' })
    expect(basePoints(5, 30, 0, false)).toEqual({ base: 2000, rank: '満貫' })
    expect(basePoints(6, 30, 0, false)).toEqual({ base: 3000, rank: '跳満' })
    expect(basePoints(8, 30, 0, false)).toEqual({ base: 4000, rank: '倍満' })
    expect(basePoints(11, 30, 0, false)).toEqual({ base: 6000, rank: '三倍満' })
    expect(basePoints(13, 30, 0, false)).toEqual({ base: 8000, rank: '数え役満' })
  })
  it('切り上げ満貫ありなら30符4翻は満貫', () => {
    expect(basePoints(4, 30, 0, true)).toEqual({ base: 2000, rank: '満貫' })
  })
  it('役満', () => {
    expect(basePoints(0, 0, 1, false)).toEqual({ base: 8000, rank: '役満' })
    expect(basePoints(0, 0, 2, false)).toEqual({ base: 16000, rank: '2倍役満' })
  })
})

describe('nextTierHint (＋N飜で◯◯)', () => {
  it('満貫未満は満貫までの飜数', () => {
    expect(nextTierHint(3, 30, 0, false)).toBe('＋2飜で満貫') // 4翻30符=7700なので+2で満貫
    expect(nextTierHint(3, 40, 0, false)).toBe('＋1飜で満貫') // 4翻40符=満貫
    expect(nextTierHint(1, 40, 0, false)).toBe('＋3飜で満貫')
  })
  it('満貫以上は次の点数帯まで', () => {
    expect(nextTierHint(5, 30, 0, false)).toBe('＋1飜で跳満')
    expect(nextTierHint(6, 30, 0, false)).toBe('＋2飜で倍満')
    expect(nextTierHint(8, 30, 0, false)).toBe('＋3飜で三倍満')
    expect(nextTierHint(11, 30, 0, false)).toBe('＋2飜で数え役満')
  })
  it('役満・数え役満はヒントなし', () => {
    expect(nextTierHint(13, 30, 0, false)).toBeNull()
    expect(nextTierHint(0, 0, 1, false)).toBeNull()
  })
  it('切り上げ満貫ありなら30符3翻は+1飜で満貫', () => {
    expect(nextTierHint(3, 30, 0, true)).toBe('＋1飜で満貫')
  })
})

describe('怒涛の戦方式 (親なし)', () => {
  it('子ロン相当: 満貫ロン 8000', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, mode: 'no-dealer' })
    expect(p.total).toBe(8000)
    expect(p.rank).toBe('満貫')
  })
  it('30符4翻ロンは7700 (切り上げなし)', () => {
    expect(calcPayment({ ...base, han: 4, fu: 30, mode: 'no-dealer' }).total).toBe(7700)
  })
  it('ツモは他家全員が子払い: 満貫ツモ 2000×3=6000', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, isTsumo: true, mode: 'no-dealer' })
    expect(p.total).toBe(6000)
    expect(p.tsumo).toMatchObject({ koEach: 2000, oya: 0, koPayers: 3 })
  })
  it('飛び等で支払いが2人なら 2000×2=4000', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, isTsumo: true, mode: 'no-dealer', koPayers: 2 })
    expect(p.total).toBe(4000)
  })
  it('40符1翻ツモ: 400×3', () => {
    const p = calcPayment({ ...base, han: 1, fu: 40, isTsumo: true, mode: 'no-dealer' })
    expect(p.total).toBe(1200)
  })
  it('役満ロン 32000', () => {
    const p = calcPayment({ ...base, han: 0, fu: 0, yakuman: 1, mode: 'no-dealer' })
    expect(p.total).toBe(32000)
  })
})

describe('通常方式', () => {
  it('親ロン 満貫 12000', () => {
    expect(calcPayment({ ...base, han: 5, fu: 30, mode: 'standard', isDealer: true }).total).toBe(12000)
  })
  it('親ツモ 満貫 4000オール', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, isTsumo: true, mode: 'standard', isDealer: true })
    expect(p.total).toBe(12000)
    expect(p.tsumo).toMatchObject({ koEach: 4000, oya: 0, koPayers: 3 })
  })
  it('子ツモ 満貫 2000・4000 (子2人+親)', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, isTsumo: true, mode: 'standard', koPayers: 2 })
    expect(p.total).toBe(8000)
    expect(p.tsumo).toMatchObject({ koEach: 2000, oya: 4000, koPayers: 2 })
  })
  it('子ツモ 満貫 支払者が親のみ: 4000', () => {
    const p = calcPayment({
      ...base,
      han: 5,
      fu: 30,
      isTsumo: true,
      mode: 'standard',
      koPayers: 0,
      dealerPays: true,
    })
    expect(p.total).toBe(4000)
    expect(p.tsumo).toMatchObject({ oya: 4000, koPayers: 0 })
  })
  it('ツモ損: 親が和了済なら親の支払いなし (子複数はオール表記)', () => {
    const p = calcPayment({
      ...base,
      han: 5,
      fu: 30,
      isTsumo: true,
      mode: 'standard',
      koPayers: 2,
      dealerPays: false,
    })
    expect(p.total).toBe(4000)
    expect(p.tsumo).toMatchObject({ koEach: 2000, oya: 0, koPayers: 2 })
  })
  it('ツモ損: 子1人のみなら「オール」を付けない', () => {
    const p = calcPayment({
      ...base,
      han: 5,
      fu: 30,
      isTsumo: true,
      mode: 'standard',
      koPayers: 1,
      dealerPays: false,
    })
    expect(p.total).toBe(2000)
    expect(p.tsumo).toMatchObject({ koEach: 2000, oya: 0, koPayers: 1 })
  })
  it('親ツモ 満貫 子2人でもオール表記 (境界値)', () => {
    const p = calcPayment({
      ...base,
      han: 5,
      fu: 30,
      isTsumo: true,
      mode: 'standard',
      isDealer: true,
      koPayers: 2,
    })
    expect(p.total).toBe(8000)
    expect(p.tsumo).toMatchObject({ koEach: 4000, oya: 0, koPayers: 2 })
  })
  it('親ツモ 満貫 子1人のみなら「オール」を付けない', () => {
    const p = calcPayment({
      ...base,
      han: 5,
      fu: 30,
      isTsumo: true,
      mode: 'standard',
      isDealer: true,
      koPayers: 1,
    })
    expect(p.total).toBe(4000)
    expect(p.tsumo).toMatchObject({ koEach: 4000, oya: 0, koPayers: 1 })
  })
  it('子ロン 40符1翻 1300', () => {
    const p = calcPayment({ ...base, han: 1, fu: 40, mode: 'standard' })
    expect(p.total).toBe(1300)
    expect(p.ron).toEqual({ from: 1300, fromWithBonus: 1300 })
    expect(p.tsumo).toBeUndefined()
  })
})

/** 満貫 (基本点2000) の standard ツモ。呼び出し側で koPayers/dealerPays を上書きする */
const manganTsumo = { ...base, han: 5, fu: 30, isTsumo: true, mode: 'standard' as const }

describe('formatAnnounce (点数申告の表示)', () => {
  it('子ツモ: 子・親を「・」で並べる', () => {
    const p = calcPayment({ ...manganTsumo, han: 7, koPayers: 2 })
    expect(formatAnnounce(p)).toBe('3,000・6,000')
  })
  it('親ツモ: オール表記', () => {
    expect(formatAnnounce(calcPayment({ ...manganTsumo, isDealer: true }))).toBe('4,000オール')
  })
  it('親ツモ 子1人のみ: オールを付けない', () => {
    const p = calcPayment({ ...manganTsumo, isDealer: true, koPayers: 1 })
    expect(formatAnnounce(p)).toBe('4,000')
  })
  it('怒涛の戦ツモ: オール表記', () => {
    const p = calcPayment({ ...manganTsumo, mode: 'no-dealer' })
    expect(formatAnnounce(p)).toBe('2,000オール')
  })
  it('支払者が親のみ: 親の額だけ', () => {
    const p = calcPayment({ ...manganTsumo, koPayers: 0, dealerPays: true })
    expect(formatAnnounce(p)).toBe('4,000')
  })
  it('ツモ損 子2人: オール表記', () => {
    const p = calcPayment({ ...manganTsumo, koPayers: 2, dealerPays: false })
    expect(formatAnnounce(p)).toBe('2,000オール')
  })
  it('ツモ損 子1人: オールを付けない', () => {
    const p = calcPayment({ ...manganTsumo, koPayers: 1, dealerPays: false })
    expect(formatAnnounce(p)).toBe('2,000')
  })
  it('ロンは放銃者の支払額', () => {
    expect(formatAnnounce(calcPayment({ ...base, han: 5, fu: 30, mode: 'standard' }))).toBe('8,000')
    const oya = calcPayment({ ...base, han: 5, fu: 30, mode: 'standard', isDealer: true })
    expect(formatAnnounce(oya)).toBe('12,000')
  })
})

describe('本場・供託 (未指定なら加算なし)', () => {
  it('省略時は bonus 0・加算表示なし', () => {
    const p = calcPayment({ ...manganTsumo, koPayers: 2 })
    expect(p.bonus).toBe(0)
    expect(p.totalWithBonus).toBe(p.total)
    expect(p.tsumo).toMatchObject({ koEachWithBonus: 2000, oyaWithBonus: 4000 })
    expect(formatWithBonusAnnounce(p)).toBeNull()
    expect(formatTotal(p)).toBe('合計 8,000点')
  })
  it('ロン省略時は合計行を出さない (申告額と重複するため)', () => {
    expect(formatTotal(calcPayment({ ...base, han: 5, fu: 30, mode: 'standard' }))).toBeNull()
  })
  it('子ツモ 跳満 1本場+供託1000: 3,000・6,000 は 3,100・6,100', () => {
    const p = calcPayment({ ...manganTsumo, han: 7, koPayers: 2, honba: 1, kyotaku: 1000 })
    expect(p.total).toBe(12000)
    expect(p.bonus).toBe(1300) // 100×1本場×3人 + 供託1000
    expect(p.totalWithBonus).toBe(13300)
    expect(p.tsumo).toMatchObject({ koEachWithBonus: 3100, oyaWithBonus: 6100 })
    expect(formatAnnounce(p)).toBe('3,000・6,000')
    expect(formatWithBonusAnnounce(p)).toBe('は 3,100・6,100')
    expect(formatTotal(p)).toBe('合計 12,000（+1,300）点')
  })
  it('親ツモ 2本場: 支払者3人ぶん加算しオール表記を保つ', () => {
    const p = calcPayment({ ...manganTsumo, isDealer: true, honba: 2 })
    expect(p.bonus).toBe(600)
    expect(formatWithBonusAnnounce(p)).toBe('は 4,200オール')
    expect(formatTotal(p)).toBe('合計 12,000（+600）点')
  })
  it('ツモ損は支払わない親のぶんを加算しない', () => {
    const p = calcPayment({ ...manganTsumo, koPayers: 2, dealerPays: false, honba: 1 })
    expect(p.bonus).toBe(200) // 子2人ぶんのみ
    expect(p.tsumo).toMatchObject({ oyaWithBonus: 0 })
    expect(formatWithBonusAnnounce(p)).toBe('は 2,100オール')
  })
  it('支払者が親のみなら親1人ぶんだけ加算', () => {
    const p = calcPayment({ ...manganTsumo, koPayers: 0, dealerPays: true, honba: 1 })
    expect(p.bonus).toBe(100)
    expect(formatWithBonusAnnounce(p)).toBe('は 4,100')
  })
  it('ロン 2本場: 放銃者が300点×本場を加算', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, mode: 'standard', honba: 2 })
    expect(p.ron).toEqual({ from: 8000, fromWithBonus: 8600 })
    expect(p.bonus).toBe(600)
    expect(p.totalWithBonus).toBe(8600)
    expect(formatWithBonusAnnounce(p)).toBe('は 8,600')
    expect(formatTotal(p)).toBe('（+600）')
  })
  it('供託のみなら支払額は変わらず合計だけ増える', () => {
    const p = calcPayment({ ...base, han: 5, fu: 30, mode: 'standard', kyotaku: 2000 })
    expect(p.ron).toEqual({ from: 8000, fromWithBonus: 8000 })
    expect(p.totalWithBonus).toBe(10000)
    expect(formatWithBonusAnnounce(p)).toBeNull()
    expect(formatTotal(p)).toBe('（+2,000）')
  })
})
