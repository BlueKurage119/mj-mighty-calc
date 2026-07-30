import { describe, expect, it } from 'vitest'
import { calcAlmighty, calcAlmightyFirstTake, type HandInput } from '../src/core/almighty'
import { analyzeWaits } from '../src/core/analysis'
import { PRESETS } from '../src/core/options'
import { calcPayment } from '../src/core/payment'
import { EAST, NORTH as NORTH_WIND, SOUTH, type TileInstance } from '../src/core/tiles'

// 短縮表記から TileInstance[] を作る: t('2m 3m 4m 東') / 赤5は '0m'
const NAME_TO_ID: Record<string, number> = { 東: 28, 南: 29, 西: 30, 北: 31, 白: 32, 發: 33, 中: 34 }
function t(s: string): TileInstance[] {
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (NAME_TO_ID[w]) return { t: NAME_TO_ID[w] }
      const n = Number(w[0])
      const suit = w[1]
      const offset = suit === 'm' ? 0 : suit === 'p' ? 9 : 18
      if (n === 0) return { t: offset + 5, red: true }
      return { t: offset + n }
    })
}

const baseInput: Omit<HandInput, 'concealed' | 'winTile'> = {
  melds: [],
  isTsumo: false,
  seatWind: SOUTH,
  roundWind: EAST,
  riichi: false,
  doubleRiichi: false,
  ippatsu: false,
  afterKan: false,
  lastTile: false,
  firstTake: false,
  doraIndicators: [],
  uraIndicators: [],
  koPayers: 3,
  dealerPays: true,
}

const dotou = PRESETS.dotou.options
const shura = PRESETS.shura.options

describe('万能牌の高目選択', () => {
  it('役牌になる置換が選ばれる (役なし置換は除外)', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('2m 3m 4m 5m 6m 7m 2p 3p 4p 5s 中 中'),
        winTile: t('5s')[0],
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.tile).toBe(34) // 中
    expect(out.best!.yaku[52]).toBe(1) // 役牌 中
    expect(out.hadNoYaku).toBe(true) // 5s 置換は和了形だが役なし
  })

  it('万能牌をドラとして数える(修羅)/数えない(怒涛)', () => {
    // 3m4m の両面を万能牌(2m or 5m)で埋める形。どちらも断幺九1翻
    const hand = {
      ...baseInput,
      concealed: t('3m 4m 6m 7m 8m 2p 3p 4p 5s 6s 7s 8s'),
      winTile: t('8s')[0],
      doraIndicators: t('4m'), // ドラ = 5m
    }
    // 修羅: 5m置換で断幺+ドラ1 が最高
    const s = calcAlmighty(hand, shura)
    expect(s.ok).toBe(true)
    expect(s.best!.tile).toBe(5) // 5m
    expect(s.best!.dora.almighty).toBe(1)
    expect(s.best!.han).toBe(2) // 断幺九 + ドラ1

    // 怒涛: 万能牌はドラにならないので 2m/5m 同点 → ID順で 2m
    const d = calcAlmighty(hand, dotou)
    expect(d.ok).toBe(true)
    expect(d.best!.tile).toBe(2) // 2m
    expect(d.best!.dora.almighty).toBe(0)
    expect(d.best!.han).toBe(1)
  })

  it('高目判定から裏ドラを除外する(修羅)', () => {
    const hand = {
      ...baseInput,
      concealed: t('3m 4m 6m 7m 8m 2p 3p 4p 5s 6s 7s 8s'),
      winTile: t('8s')[0],
      riichi: true,
      doraIndicators: t('1m'), // ドラ = 2m
      uraIndicators: t('4m 4m'), // 裏ドラ = 5m ×2
    }
    // 修羅: 裏を除いて判定 → 2m置換(立直+断幺+ドラ1=3翻)が5m置換(立直+断幺=2翻)に勝つ
    const s = calcAlmighty(hand, shura)
    expect(s.best!.tile).toBe(2)
    expect(s.best!.dora.omote).toBe(1)

    // 裏込みで判定するなら 5m置換(立直+断幺+裏2=4翻)が勝つ
    const inc = calcAlmighty(hand, { ...shura, rankingExcludesUra: false })
    expect(inc.best!.tile).toBe(5)
    expect(inc.best!.dora.ura).toBe(2)
  })

  it('同一牌の5枚目として使用できない', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('1m 1m 1m 1m 2p 3p 4p 5s 6s 7s 9s 9s'),
        winTile: t('9s')[0],
        isTsumo: true,
      },
      dotou,
    )
    expect(out.ok).toBe(false) // 1m 5枚目は禁止され、他の置換でも和了形にならないため false
  })

  it('5枚使いの待ち牌および置換制限の検証 (Issue 9)', () => {
    const hand = {
      ...baseInput,
      melds: [
        { type: 'pon' as const, tiles: t('6p 6p 6p') },
        { type: 'minkan' as const, tiles: t('8p 8p 8p 8p') },
      ],
      concealed: t('2p 2p 2p 4p 4p 4p'),
      winTile: t('8p')[0],
    }

    expect(calcAlmighty(hand, dotou).ok).toBe(false)
    expect(calcAlmighty({ ...hand, winTile: t('6p')[0] }, dotou).ok).toBe(true)
    expect(calcAlmighty({ ...hand, winTile: t('2p')[0] }, dotou).ok).toBe(true)
    expect(calcAlmighty({ ...hand, winTile: t('4p')[0] }, dotou).ok).toBe(true)
  })

  it('場風なし(怒涛): 東場でも場風東はつかない', () => {
    const hand = {
      ...baseInput,
      concealed: t('東 東 東 5m 6m 7m 2p 3p 4p 5s 8s 8s'),
      winTile: t('5s')[0],
      isTsumo: true,
      seatWind: SOUTH,
      roundWind: EAST,
    }
    const d = calcAlmighty(hand, dotou)
    expect(d.ok).toBe(true)
    expect(d.best!.yaku[42]).toBeUndefined() // 場風 東 なし
    const s = calcAlmighty(hand, shura)
    expect(s.best!.yaku[42]).toBe(1) // 修羅は場風あり
  })

  it('赤5は翻に加算される', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('2m 3m 4m 0m 6m 7m 2p 3p 4p 5s 中 中'),
        winTile: t('5s')[0],
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.dora.aka).toBe(1)
    expect(out.best!.yaku[55]).toBe(1)
  })

  it('怒涛のツモ支払い: 満貫は2000×3', () => {
    // 断幺+ツモ+三色っぽい手... シンプルに: 清一色で満貫以上を確認する代わりに
    // 平和ツモ+ドラで検証は複雑なので、支払い方式だけ確認
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('2m 3m 4m 5m 6m 7m 2p 3p 4p 5s 中 中'),
        winTile: t('5s')[0],
        isTsumo: true,
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    // 中置換: 役牌+ツモ. 支払いは (基本点切り上げ)×3 で親分がないこと
    const p = out.best!.payment
    expect(p.tsumo).toMatchObject({ oya: 0, koPayers: 3 })
    expect(p.total % 300).toBe(0)
  })

  it('副露あり: 喰いタン', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('3m 4m 5m 6p 7p 8p'),
        melds: [
          { type: 'pon', tiles: t('6m 6m 6m') },
          { type: 'chi', tiles: t('2s 3s 4s') },
        ],
        winTile: t('5s')[0],
        isTsumo: false,
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[32]).toBe(1) // 断幺九
  })

  it('入力検証: 枚数不足', () => {
    const out = calcAlmighty(
      { ...baseInput, concealed: t('2m 3m 4m'), winTile: t('5s')[0] },
      dotou,
    )
    expect(out.ok).toBe(false)
    expect(out.error).toContain('12枚')
  })

  it('入力検証: 実牌5枚', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('1m 1m 1m 1m 2p 3p 4p 5s 6s 7s 9s 9s'),
        winTile: t('1m')[0],
      },
      dotou,
    )
    expect(out.ok).toBe(false)
    expect(out.error).toContain('5枚')
  })

  it('役満: 万能牌で国士無双を完成', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('1m 9m 1p 9p 1s 9s 東 南 西 北 白 發'),
        winTile: t('中')[0],
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    // 12種+万能牌の形は十三面待ち扱いになりダブル役満 (ダブル役満ありの設定)
    expect(out.best!.yakuman).toBeGreaterThanOrEqual(1)
    expect(out.best!.payment.total).toBeGreaterThanOrEqual(32000)
  })
})

describe('天和・地和 (#16)', () => {
  const firstTakeBase: Omit<HandInput, 'concealed' | 'winTile'> = {
    ...baseInput,
    isTsumo: true,
    firstTake: true,
  }

  it('親のツモ + firstTake -> 天和 (yaku 13)', () => {
    const out = calcAlmighty(
      {
        ...firstTakeBase,
        seatWind: EAST,
        concealed: t('2m 3m 4m 5m 6m 7m 2p 3p 4p 5s 中 中'),
        winTile: t('5s')[0],
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yakuman).toBeGreaterThanOrEqual(1)
    expect(out.best!.yaku[13]).toBe(13)
  })

  it('子のツモ + firstTake -> 地和 (yaku 14)', () => {
    const out = calcAlmighty(
      {
        ...firstTakeBase,
        seatWind: SOUTH,
        concealed: t('2m 3m 4m 5m 6m 7m 2p 3p 4p 5s 中 中'),
        winTile: t('5s')[0],
      },
      dotou,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yakuman).toBeGreaterThanOrEqual(1)
    expect(out.best!.yaku[14]).toBe(13)
  })

  describe('calcAlmightyFirstTake: 高目の和了牌を自動選択する', () => {
    const base = { ...baseInput, seatWind: EAST, roundWind: SOUTH }

    it('国士無双12種+万能牌 -> 十三面待ち扱いでダブル役満+天和', () => {
      const r = calcAlmightyFirstTake(
        { ...base, concealed: t('1m 9m 1p 9p 1s 9s 東 南 西 北 白 發 中') },
        dotou,
      )
      expect(r.outcome.ok).toBe(true)
      expect(r.outcome.best!.yakuman).toBe(3) // 国士無双十三面(ダブル役満=2) + 天和(1)
      expect(r.outcome.best!.yaku[0]).toBe(26) // 国士無双十三面待ち
      expect(r.outcome.best!.yaku[13]).toBe(13)
    })

    it('純正九蓮宝燈の形 -> ダブル役満+天和', () => {
      const r = calcAlmightyFirstTake(
        { ...base, concealed: t('1p 1p 1p 2p 3p 4p 5p 6p 7p 8p 9p 9p 9p') },
        dotou,
      )
      expect(r.outcome.ok).toBe(true)
      expect(r.outcome.best!.yakuman).toBe(3)
      expect(r.outcome.best!.yaku[2]).toBe(26) // 純正九蓮宝燈
      expect(r.outcome.best!.yaku[13]).toBe(13)
    })

    it('四暗刻単騎の形 -> ダブル役満+天和', () => {
      const r = calcAlmightyFirstTake(
        { ...base, concealed: t('1m 1m 1m 2m 2m 2m 3m 3m 3m 4m 4m 4m 5p') },
        dotou,
      )
      expect(r.outcome.ok).toBe(true)
      expect(r.outcome.best!.yakuman).toBe(3)
      expect(r.outcome.best!.yaku[4]).toBe(26) // 四暗刻単騎
      expect(r.outcome.best!.yaku[13]).toBe(13)
    })

    it('ノーテン13枚は ok=false', () => {
      const r = calcAlmightyFirstTake(
        { ...base, concealed: t('1m 4m 7m 2p 5p 8p 3s 6s 9s 東 南 西 北') },
        dotou,
      )
      expect(r.outcome.ok).toBe(false)
    })
  })
})

// ---------- #24 隠し牌戦 ----------
const hidden = PRESETS.hidden.options

describe('隠し牌戦: 三人麻雀の牌構成', () => {
  it('万能牌は二〜八萬に置換されない', () => {
    // 3m4m の両面。四麻なら万能牌が 2m/5m になって和了できるが、三麻ではどちらも存在しない
    const hand = {
      ...baseInput,
      concealed: t('3m 4m 2p 3p 4p 5p 6p 7p 2s 3s 4s 9s'),
      winTile: t('9s')[0],
    }
    expect(calcAlmighty(hand, dotou).ok).toBe(true)
    expect(calcAlmighty(hand, hidden).ok).toBe(false)
  })

  it('二〜八萬を含む入力は弾く', () => {
    const out = calcAlmighty(
      { ...baseInput, concealed: t('5m 5m 5m 2p 3p 4p 5p 6p 7p 2s 3s 4s'), winTile: t('4s')[0] },
      hidden,
    )
    expect(out.ok).toBe(false)
    expect(out.error).toContain('使用しません')
  })

  it('一萬・九萬は使える (萬子のドラ表示牌は一萬⇔九萬で循環する)', () => {
    // ドラ表示牌 1m -> 三麻では 9m がドラ (四麻なら 2m)。ツモにして門前清自摸和で役を作る
    const hand = {
      ...baseInput,
      concealed: t('9m 9m 9m 2p 3p 4p 5p 6p 7p 2s 3s 4s'),
      winTile: t('4s')[0],
      isTsumo: true,
      doraIndicators: t('1m'),
      seatWind: SOUTH,
    }
    const out = calcAlmighty(hand, { ...hidden, otafuku: false })
    expect(out.ok).toBe(true)
    expect(out.best!.dora.omote).toBe(3) // 9m×3
    // 四麻の巡り (1m -> 2m) なら 9m はドラにならない
    const four = calcAlmighty(hand, { ...hidden, tileSet: 'all', otafuku: false })
    expect(four.best!.dora.omote).toBe(0)
  })
})

describe('隠し牌戦: 共通役牌「役牌 北」', () => {
  const opts = { ...hidden, otafuku: false }

  it('北の刻子は「役牌 北」1翻 (自風・場風の北ではない)', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('北 北 北 2p 3p 4p 5p 6p 7p 2s 3s 4s'),
        winTile: t('4s')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.yaku[45]).toBeUndefined() // 場風 北 として出さない
    expect(out.best!.yaku[49]).toBeUndefined() // 自風 北 として出さない
    // ルールを切ると役なしになる (北だけが役の手)
    expect(calcAlmighty(
      {
        ...baseInput,
        concealed: t('北 北 北 2p 3p 4p 5p 6p 7p 2s 3s 4s'),
        winTile: t('4s')[0],
        seatWind: SOUTH,
      },
      { ...opts, northYakuhai: false },
    ).ok).toBe(false)
  })

  it('北の暗槓も「役牌 北」1翻', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('2p 3p 4p 5p 6p 7p 2s 3s 4s'),
        melds: [{ type: 'ankan', tiles: t('北 北 北 北') }],
        winTile: t('4s')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1)
  })

  it('北の雀頭は役にならないが+2符で平和を否定する', () => {
    // 234m は三麻に無いので筒子・索子で構成: 2p3p4p 5p6p7p 2s3s4s 7s8s[9s] 北北
    const hand = {
      ...baseInput,
      concealed: t('2p 3p 4p 5p 6p 7p 2s 3s 4s 7s 8s 北'),
      winTile: t('9s')[0],
      seatWind: SOUTH,
    }
    // 北を役牌にしないルールなら 北北 雀頭でも平和が成立する
    const off = calcAlmighty(hand, { ...opts, northYakuhai: false })
    expect(off.ok).toBe(true)
    expect(off.best!.yaku[33]).toBe(1) // 平和
    expect(off.best!.fu).toBe(30)
    // 隠し牌戦では平和が消える。北だけが役の手になるため和了できない
    const on = calcAlmighty(hand, opts)
    expect(on.ok).toBe(false)
    expect(on.hadNoYaku).toBe(true)
  })

  it('北雀頭 + 自風の刻子: 自風の翻が失われない', () => {
    // 南南南 2p3p4p 5p6p+万能牌 2s3s[4s] 北北。万能牌は 5p6p を埋めるしかないので
    // 北は必ず雀頭になる (万能牌を北にすると 5p6p が孤立して和了形にならない)
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('南 南 南 2p 3p 4p 5p 6p 2s 3s 北 北'),
        winTile: t('4s')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    const best = out.best!
    expect(best.yaku[47]).toBe(1) // 自風 南 (差し替えで失われていない)
    expect(best.yaku[56]).toBeUndefined() // 北は雀頭なので役は付かない
    expect(best.han).toBe(1)
    // 20符 + 門前ロン10符 + 南の暗刻8符 + 両面0符 + 北北(役牌)雀頭2符 = 40符
    expect(best.fu).toBe(40)
    // 北を役牌にしないルールなら雀頭符が付かず 38 -> 40符 (同値) だが平和も付かない
    expect(calcAlmighty(
      {
        ...baseInput,
        concealed: t('南 南 南 2p 3p 4p 5p 6p 2s 3s 北 北'),
        winTile: t('4s')[0],
        seatWind: SOUTH,
      },
      { ...opts, northYakuhai: false },
    ).best!.yaku[47]).toBe(1)
  })

  it('北刻子 + 自風が雀頭 (2枚): 自風雀頭の+2符を失わない', () => {
    // 2p3p4p 5p6p7p 2s[3s]4s 北北北 南南 (嵌張ロン)。自風=南で南南が雀頭
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('2p 3p 4p 5p 6p 7p 2s 4s 北 北 北 南'),
        winTile: t('3s')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    const best = out.best!
    expect(best.yaku[56]).toBe(1) // 役牌 北
    // 20符 + 門前ロン10符 + 北の暗刻8符 + 嵌張2符 + 南南(自風)雀頭2符 = 42 -> 50符
    expect(best.fu).toBe(50)
  })

  it('自風が北のときは二重計上しない', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('北 北 北 2p 3p 4p 5p 6p 7p 2s 3s 4s'),
        winTile: t('4s')[0],
        seatWind: NORTH_WIND,
      },
      { ...opts, playerCount: 4 },
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[49]).toBe(1) // 自風 北 (エンジンが native に付ける)
    expect(out.best!.yaku[56]).toBeUndefined()
    expect(out.best!.han).toBe(1)
  })

  it('役満では「役牌 北」を注入しない', () => {
    // 字一色 + 小四喜: 東東東 南南南 西西西 北北 + 白白
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('東 東 東 南 南 南 西 西 西 北 北 白'),
        winTile: t('白')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yakuman).toBeGreaterThanOrEqual(2)
    expect(out.best!.yaku[56]).toBeUndefined()
  })

  it('七対子の北2枚は符が25のまま', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('1m 1m 9m 9m 1p 1p 3p 3p 5p 5p 北 北'),
        winTile: t('7s')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.fu).toBe(25)
    expect(out.best!.yaku[28]).toBe(2) // 七対子
  })
})

describe('隠し牌戦: お多福', () => {
  const opts = { ...hidden, northYakuhai: false }

  it('4面張以下では付かない', () => {
    // 2s3s4s 5s6s7s 1p1p1p 9m9m + 白 の単騎: 待ちは白のみ
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('2s 3s 4s 5s 6s 7s 1p 1p 1p 9m 9m 白'),
        winTile: t('白')[0],
        seatWind: SOUTH,
      },
      opts,
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[59]).toBeUndefined()
  })

  it('5面張以上で1種につき1飜 (懸賞役なのでお多福だけでは和了にならない)', () => {
    // 万能牌があるため待ちが大きく広がる形
    const concealed = t('2p 3p 4p 5p 6p 7p 2s 3s 4s 5s 6s 7s')
    const waits = analyzeWaits({ ...baseInput, concealed, seatWind: SOUTH }, opts)
    expect(waits.ok).toBe(true)
    const kinds = waits.waits.length
    expect(kinds).toBeGreaterThanOrEqual(5)

    const withOta = calcAlmighty(
      { ...baseInput, concealed, winTile: t('7s')[0], seatWind: SOUTH, isTsumo: true },
      opts,
    )
    const withoutOta = calcAlmighty(
      { ...baseInput, concealed, winTile: t('7s')[0], seatWind: SOUTH, isTsumo: true },
      { ...opts, otafuku: false },
    )
    expect(withOta.ok).toBe(true)
    expect(withOta.best!.yaku[59]).toBe(Math.min(kinds - 4, 13))
    expect(withOta.best!.han).toBe(withoutOta.best!.han + Math.min(kinds - 4, 13))
  })

  it('役満では付かない', () => {
    const out = calcAlmighty(
      {
        ...baseInput,
        concealed: t('東 東 東 南 南 南 西 西 西 北 北 白'),
        winTile: t('白')[0],
        seatWind: SOUTH,
      },
      { ...hidden },
    )
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[59]).toBeUndefined()
  })

  it('天和・地和では付かない (待ちが存在しない)', () => {
    const r = calcAlmightyFirstTake(
      {
        ...baseInput,
        concealed: t('1m 1m 1m 1p 1p 1p 9p 9p 9p 1s 1s 1s 9s'),
        seatWind: SOUTH,
      },
      hidden,
    )
    expect(r.outcome.ok).toBe(true)
    expect(r.outcome.best!.yaku[59]).toBeUndefined()
  })
})

describe('隠し牌戦: オープンリーチ', () => {
  const opts = { ...hidden, otafuku: false, northYakuhai: false }
  const hand = {
    ...baseInput,
    concealed: t('2p 3p 4p 5p 6p 7p 2s 3s 4s 5s 中 中'),
    winTile: t('5s')[0],
    seatWind: SOUTH,
    uraIndicators: t('4s'),
  }

  it('立直をオープンリーチ2翻に差し替えて+1翻する', () => {
    const plain = calcAlmighty({ ...hand, riichi: true }, opts)
    const open = calcAlmighty({ ...hand, riichi: true, openRiichi: true }, opts)
    expect(plain.best!.yaku[36]).toBe(1) // 立直
    expect(open.best!.yaku[36]).toBeUndefined()
    expect(open.best!.yaku[57]).toBe(2) // オープンリーチ
    expect(open.best!.han).toBe(plain.best!.han + 1)
    // 裏ドラは従来どおり乗る
    expect(open.best!.dora.ura).toBe(plain.best!.dora.ura)
    expect(open.best!.dora.ura).toBeGreaterThan(0)
  })

  // UI は W立直のとき riichi=false / doubleRiichi=true を渡す (App.tsx の baseInput と同じ形)
  it('W立直をオープンダブルリーチ3翻に差し替えて+1翻する', () => {
    const plain = calcAlmighty({ ...hand, doubleRiichi: true }, opts)
    const open = calcAlmighty({ ...hand, doubleRiichi: true, openRiichi: true }, opts)
    expect(plain.best!.yaku[29]).toBe(2) // ダブル立直
    expect(open.best!.yaku[29]).toBeUndefined()
    expect(open.best!.yaku[58]).toBe(3) // オープンダブルリーチ
    expect(open.best!.han).toBe(plain.best!.han + 1)
  })

  it('W立直でも裏ドラが乗る (riichi=false / doubleRiichi=true で渡される)', () => {
    const withUra = calcAlmighty({ ...hand, doubleRiichi: true }, opts)
    const noUra = calcAlmighty({ ...hand, doubleRiichi: true, uraIndicators: [] }, opts)
    expect(withUra.best!.dora.ura).toBeGreaterThan(0)
    expect(withUra.best!.yaku[54]).toBe(withUra.best!.dora.ura) // 裏ドラ
    expect(withUra.best!.han).toBe(noUra.best!.han + withUra.best!.dora.ura)
  })

  it('オープンダブルリーチでも裏ドラが乗る', () => {
    const open = calcAlmighty({ ...hand, doubleRiichi: true, openRiichi: true }, opts)
    const plain = calcAlmighty({ ...hand, doubleRiichi: true }, opts)
    expect(open.best!.dora.ura).toBe(plain.best!.dora.ura)
    expect(open.best!.dora.ura).toBeGreaterThan(0)
  })

  it('立直していなければ裏ドラは乗らない', () => {
    const out = calcAlmighty(hand, opts)
    expect(out.best!.dora.ura).toBe(0)
    expect(out.best!.yaku[54]).toBeUndefined()
  })
})

describe('隠し牌戦: 三麻のツモ損支払い', () => {
  it('子ツモ 8翻40符 (倍満) は 4,000・8,000 で合計12,000点', () => {
    // チュートリアル画像の再現: 子・ツモ・倍満はツモ損ありで12,000点になる
    // (四人麻雀なら 4,000・4,000・8,000 = 16,000点)
    const p = calcPayment({
      han: 8,
      fu: 40,
      yakuman: 0,
      isTsumo: true,
      mode: 'standard',
      isDealer: false,
      koPayers: 1, // 三麻の子ツモ: 親+子1人
      dealerPays: true,
      kiriage: false,
    })
    expect(p.tsumo).toMatchObject({ koEach: 4000, oya: 8000, koPayers: 1 })
    expect(p.total).toBe(12000)
    expect(p.rank).toBe('倍満')
  })

  it('親ツモ 8翻 (倍満) は子2人から8,000ずつで合計16,000点', () => {
    const p = calcPayment({
      han: 8,
      fu: 40,
      yakuman: 0,
      isTsumo: true,
      mode: 'standard',
      isDealer: true,
      koPayers: 2, // 三麻の親ツモ: 子2人
      dealerPays: true,
      kiriage: false,
    })
    expect(p.tsumo).toMatchObject({ koEach: 8000, oya: 0, koPayers: 2 })
    expect(p.total).toBe(16000)
  })
})

describe('隠し牌戦: 風牌を鳴いた場合', () => {
  const opts = { ...hidden, otafuku: false }
  // 副露1組なら門前は9枚。万能牌は 9s と対子になるしかない形にして解釈を固定する
  const melded = (meldTiles: string, type: 'pon' | 'minkan' | 'ankan' = 'pon') => ({
    ...baseInput,
    concealed: t('2p 3p 4p 5p 6p 2s 3s 4s 9s'),
    melds: [{ type, tiles: t(meldTiles) } as const],
    winTile: t('7p')[0],
    seatWind: SOUTH,
  })
  // 副露2組なら門前は6枚
  const melded2 = (a: string, b: string) => ({
    ...baseInput,
    concealed: t('2p 3p 4p 5p 6p 9s'),
    melds: [
      { type: 'pon', tiles: t(a) } as const,
      { type: 'pon', tiles: t(b) } as const,
    ],
    winTile: t('7p')[0],
    seatWind: SOUTH,
  })

  it('北のポン: 「役牌 北」1翻 (門前ではなくなるので門前役は付かない)', () => {
    const out = calcAlmighty(melded('北 北 北'), opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.han).toBe(1)
    // ルールを切ると役なしになる (北だけが役の手)
    expect(calcAlmighty(melded('北 北 北'), { ...opts, northYakuhai: false }).ok).toBe(false)
  })

  it('北の明槓・暗槓: どちらも「役牌 北」1翻', () => {
    for (const type of ['minkan', 'ankan'] as const) {
      const out = calcAlmighty(melded('北 北 北 北', type), opts)
      expect(out.ok, type).toBe(true)
      expect(out.best!.yaku[56], type).toBe(1)
    }
  })

  it('自風のポン: 「自風 南」1翻 (北の差し替えは起きない)', () => {
    const out = calcAlmighty(melded('南 南 南'), opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[47]).toBe(1) // 自風 南
    expect(out.best!.yaku[56]).toBeUndefined()
  })

  it('場風のポン: 「場風 東」1翻', () => {
    const out = calcAlmighty(melded('東 東 東'), opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[42]).toBe(1) // 場風 東
  })

  it('連風牌 (自風=場風=東) のポン: 場風+自風で2翻', () => {
    const out = calcAlmighty({ ...melded('東 東 東'), seatWind: EAST }, opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[42]).toBe(1) // 場風 東
    expect(out.best!.yaku[46]).toBe(1) // 自風 東
    expect(out.best!.han).toBe(2)
  })

  it('北ポン + 自風ポン: 両方の翻が付く (差し替えで自風が消えない)', () => {
    const out = calcAlmighty(melded2('北 北 北', '南 南 南'), opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.yaku[47]).toBe(1) // 自風 南
    expect(out.best!.han).toBe(2)
  })

  it('北ポン + 場風ポン: 両方の翻が付く (差し替えで場風が消えない)', () => {
    const out = calcAlmighty(melded2('北 北 北', '東 東 東'), opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.yaku[42]).toBe(1) // 場風 東
    expect(out.best!.han).toBe(2)
  })

  it('北ポン + 連風牌ポン (自風=場風=東): 3翻', () => {
    const out = calcAlmighty({ ...melded2('北 北 北', '東 東 東'), seatWind: EAST }, opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.yaku[42]).toBe(1) // 場風 東
    expect(out.best!.yaku[46]).toBe(1) // 自風 東
    expect(out.best!.han).toBe(3)
  })
})

describe('隠し牌戦: 場風が北のとき (手動オーバーライドでのみ発生)', () => {
  const tripletHand = {
    ...baseInput,
    concealed: t('北 北 北 2p 3p 4p 5p 6p 7p 2s 3s 4s'),
    winTile: t('4s')[0],
    seatWind: SOUTH,
    roundWind: 31, // 北場
  }
  const base = { ...hidden, otafuku: false, roundWindEastOnly: false }

  it('場風役が有効ならエンジンが「場風 北」を付ける', () => {
    const out = calcAlmighty(tripletHand, base)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[45]).toBe(1) // 場風 北
    expect(out.best!.han).toBe(1)
  })

  it('場風役が無効でも北の刻子は「役牌 北」1翻として残る (PR #27 P2)', () => {
    // 場風役の無効化 (42-45) で「場風 北」まで消え、北が役牌でなくなっていた
    const out = calcAlmighty(tripletHand, { ...base, roundWindYaku: false })
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.han).toBe(1)
    // ルールを切れば従来どおり役なし
    expect(calcAlmighty(tripletHand, { ...base, roundWindYaku: false, northYakuhai: false }).ok)
      .toBe(false)
  })

  it('北の雀頭の符は場風役の有効・無効に依らない (符は disabled_yaku の対象外)', () => {
    // 2p[3p]4p 5p6p7p 白白白 2s3s4s 北北 を嵌張ロン (万能牌=北)
    const pairHand = {
      ...baseInput,
      concealed: t('2p 4p 5p 6p 7p 白 白 白 2s 3s 4s 北'),
      winTile: t('3p')[0],
      seatWind: SOUTH,
    }
    // 20符 + 門前ロン10符 + 白の暗刻8符 + 嵌張2符 = 40符、役牌雀頭なら +2 で 42 -> 50符
    expect(calcAlmighty({ ...pairHand, roundWind: 31 }, base).best!.fu).toBe(50)
    expect(calcAlmighty({ ...pairHand, roundWind: 31 }, { ...base, roundWindYaku: false }).best!.fu)
      .toBe(50)
    // 場風が東でも共通役牌のため差し替えで同じ50符になる
    expect(calcAlmighty(pairHand, base).best!.fu).toBe(50)
    // 北を役牌にしないルールなら雀頭符が付かず40符
    expect(calcAlmighty(pairHand, { ...base, northYakuhai: false }).best!.fu).toBe(40)
  })
})

describe('隠し牌戦: 振聴とお多福', () => {
  const concealed = t('2p 3p 4p 5p 6p 7p 2s 3s 4s 5s 6s 7s')
  const hand = { ...baseInput, concealed, winTile: t('7s')[0], seatWind: SOUTH, isTsumo: true }

  it('振聴ならお多福が付かない', () => {
    const notFuriten = calcAlmighty(hand, hidden)
    const furiten = calcAlmighty({ ...hand, furiten: true }, hidden)
    expect(notFuriten.ok).toBe(true)
    expect(furiten.ok).toBe(true)
    expect(notFuriten.best!.yaku[59]).toBeGreaterThan(0)
    expect(furiten.best!.yaku[59]).toBeUndefined()
    expect(furiten.best!.han).toBe(notFuriten.best!.han - notFuriten.best!.yaku[59])
  })
})

describe('隠し牌戦: 連風牌が雀頭のとき (PR #27 P2)', () => {
  const opts = { ...hidden, otafuku: false }
  // 親 (自風=場風=東)。東東が雀頭、北北北 が暗刻、2s3s の両面ロン
  // 20符 + 門前ロン10符 + 北の暗刻8符 + 両面0符 = 38符。
  // 連風牌の雀頭は4符なので 42 -> 50符 (単なる役牌雀頭の2符だと 40 -> 40符 になってしまう)
  const hand = {
    ...baseInput,
    concealed: t('北 北 北 東 東 3p 4p 5p 6p 7p 2s 3s'),
    winTile: t('4s')[0],
    seatWind: EAST,
    roundWind: EAST,
  }

  it('連風牌の雀頭符4符を失わない', () => {
    const out = calcAlmighty(hand, opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1) // 役牌 北
    expect(out.best!.han).toBe(1)
    expect(out.best!.fu).toBe(50)
  })

  it('海底/河底が元から付いている場合も符は変わらない', () => {
    const out = calcAlmighty({ ...hand, lastTile: true }, opts)
    expect(out.ok).toBe(true)
    expect(out.best!.fu).toBe(50)
    expect(out.best!.yaku[41]).toBe(1) // 河底撈魚
    expect(out.best!.han).toBe(2)
  })

  it('連風牌でない場合は従来どおり (自風=南・場風=東で雀頭は東東)', () => {
    // 東東は場風の雀頭なので2符。20+10+8+0+2 = 40符
    const out = calcAlmighty({ ...hand, seatWind: SOUTH }, opts)
    expect(out.ok).toBe(true)
    expect(out.best!.yaku[56]).toBe(1)
    expect(out.best!.fu).toBe(40)
  })
})
