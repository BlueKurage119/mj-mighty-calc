import { describe, expect, it } from 'vitest'
import { calc, Tile, Yaku } from 'riichi-rs-bundlers'

// riichi-rs-bundlers の挙動検証スパイク
describe('riichi-rs-bundlers spike', () => {
  it('計算できる: 平和ツモ', () => {
    // 234m 567m 234p 567s 88s + ツモ 2m... 手: 23m+風待ちでなく単純な完成形
    const r = calc({
      closed_part: [
        Tile.M2, Tile.M3, Tile.M4,
        Tile.M5, Tile.M6, Tile.M7,
        Tile.P2, Tile.P3, Tile.P4,
        Tile.S5, Tile.S6,
        Tile.S8, Tile.S8,
        Tile.S7, // ツモ牌は末尾
      ],
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yaku[Yaku.Pinfu]).toBe(1)
    expect(r.yaku[Yaku.Menzentsumo]).toBe(1)
    expect(r.fu).toBe(20)
  })

  it('同一牌5枚を受け付けるか (5枚目使用可ルールに必要)', () => {
    // 111m ×4枚 + 5枚目の1m を含む: 11111m 234p 567s 99s + 頭側で使う形
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M1, Tile.M1, Tile.M1, Tile.M1,
        Tile.P2, Tile.P3, Tile.P4,
        Tile.S5, Tile.S6, Tile.S7,
        Tile.S9, Tile.S9,
        Tile.S9,
      ],
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South },
    })
    // 111m 11m(頭)... 5枚使い。是非を確認
    // eslint-disable-next-line no-console
    console.log('five-copy result:', JSON.stringify(r))
  })

  it('ドラを自前計算するため dora を渡さなければドラ0', () => {
    const r = calc({
      closed_part: [
        Tile.M2, Tile.M3, Tile.M4,
        Tile.M5, Tile.M6, Tile.M7,
        Tile.P2, Tile.P3, Tile.P4,
        Tile.S5, Tile.S6, Tile.S7,
        Tile.S8,
      ],
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South, tile_discarded_by_someone: Tile.S8 },
    })
    expect(r.yaku[Yaku.Dora]).toBeUndefined()
  })

  it('場風役を disabled_yaku で無効化できる', () => {
    const base = {
      closed_part: [
        Tile.East, Tile.East, Tile.East,
        Tile.M5, Tile.M6, Tile.M7,
        Tile.P2, Tile.P3, Tile.P4,
        Tile.S5, Tile.S6, Tile.S7,
        Tile.S8, Tile.S8,
      ],
      open_part: [] as [],
    }
    const withBakaze = calc({
      ...base,
      options: { bakaze: Tile.East, jikaze: Tile.East },
    })
    expect(withBakaze.yaku[Yaku.RoundWindEast]).toBe(1)
    expect(withBakaze.yaku[Yaku.OwnWindEast]).toBe(1)

    const disabled = calc({
      ...base,
      options: {
        bakaze: Tile.East,
        jikaze: Tile.East,
        disabled_yaku: [
          Yaku.RoundWindEast, Yaku.RoundWindSouth, Yaku.RoundWindWest, Yaku.RoundWindNorth,
        ],
      },
    })
    expect(disabled.yaku[Yaku.RoundWindEast]).toBeUndefined()
    expect(disabled.yaku[Yaku.OwnWindEast]).toBe(1)
  })

  it('役満: 国士無双', () => {
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M9, Tile.P1, Tile.P9, Tile.S1, Tile.S9,
        Tile.East, Tile.South, Tile.West, Tile.North,
        Tile.Haku, Tile.Hatsu, Tile.Chun, Tile.Chun,
      ],
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBeGreaterThanOrEqual(1)
  })

  it('副露あり: 喰いタン', () => {
    const r = calc({
      closed_part: [
        Tile.M3, Tile.M4, Tile.M5,
        Tile.P6, Tile.P7, Tile.P8,
        Tile.S5,
      ],
      open_part: [[true, [Tile.S2, Tile.S3, Tile.S4]], [true, [Tile.M6, Tile.M6, Tile.M6]]],
      options: {
        bakaze: Tile.East, jikaze: Tile.South,
        allow_kuitan: true,
        tile_discarded_by_someone: Tile.S5,
      },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yaku[Yaku.Tanyao]).toBe(1)
  })

  it('符とロン点数: 子ロン 40符1翻 = 1300', () => {
    // 111m(暗刻) 456m 789p 234s 99s ロン... 40符になる形: 純チャンでなく単純に
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M1, Tile.M1,
        Tile.M4, Tile.M5, Tile.M6,
        Tile.P7, Tile.P8, Tile.P9,
        Tile.S2, Tile.S3,
        Tile.S9, Tile.S9,
      ],
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South, riichi: true, tile_discarded_by_someone: Tile.S4 },
    })
    expect(r.is_agari).toBe(true)
    console.log('fu/han/ten:', r.fu, r.han, r.ten)
  })

  // #16 天和・地和対応: first_take オプションの実挙動確認
  it('親のツモ + first_take -> 天和(Yaku.Tenhou)が単独役満として発火する', () => {
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M2, Tile.M3, Tile.M4, Tile.M5, Tile.M6, Tile.M7, Tile.M8, Tile.M9,
        Tile.S1, Tile.S2, Tile.S3,
        Tile.East, Tile.East,
      ],
      open_part: [],
      options: { first_take: true, bakaze: Tile.South, jikaze: Tile.East },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBe(1)
    expect(r.yaku[Yaku.Tenhou]).toBe(13)
    expect(r.yaku[Yaku.Chihou]).toBeUndefined()
  })

  it('子のツモ + first_take -> 地和(Yaku.Chihou)が単独役満として発火する', () => {
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M2, Tile.M3, Tile.M4, Tile.M5, Tile.M6, Tile.M7, Tile.M8, Tile.M9,
        Tile.S1, Tile.S2, Tile.S3,
        Tile.East, Tile.East,
      ],
      open_part: [],
      options: { first_take: true, bakaze: Tile.South, jikaze: Tile.South },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBe(1)
    expect(r.yaku[Yaku.Chihou]).toBe(13)
    expect(r.yaku[Yaku.Tenhou]).toBeUndefined()
  })

  it('ロン + first_take は人和(Yaku.Renhou)を発火せず通常のロン判定になる', () => {
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M2, Tile.M3, Tile.M4, Tile.M5, Tile.M6, Tile.M7, Tile.M8, Tile.M9,
        Tile.S1, Tile.S2, Tile.S3,
        Tile.East,
      ],
      open_part: [],
      options: {
        first_take: true,
        tile_discarded_by_someone: Tile.East,
        bakaze: Tile.South,
        jikaze: Tile.South,
      },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBe(0)
    expect(r.yaku[Yaku.Renhou]).toBeUndefined()
  })

  it('first_take + riichi/last_tile を同時指定しても天和の判定を阻害しない', () => {
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M2, Tile.M3, Tile.M4, Tile.M5, Tile.M6, Tile.M7, Tile.M8, Tile.M9,
        Tile.S1, Tile.S2, Tile.S3,
        Tile.East, Tile.East,
      ],
      open_part: [],
      options: {
        first_take: true,
        riichi: true,
        last_tile: true,
        bakaze: Tile.South,
        jikaze: Tile.East,
      },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBe(1)
    expect(r.yaku[Yaku.Tenhou]).toBe(13)
  })

  it('天和 + 四暗刻単騎 (allow_double_yakuman) -> 3倍役満として複合する', () => {
    // 111m 222m 333m 444m 55p (単騎待ち5p) の四暗刻単騎
    const r = calc({
      closed_part: [
        Tile.M1, Tile.M1, Tile.M1,
        Tile.M2, Tile.M2, Tile.M2,
        Tile.M3, Tile.M3, Tile.M3,
        Tile.M4, Tile.M4, Tile.M4,
        Tile.P5, Tile.P5,
      ],
      open_part: [],
      options: {
        first_take: true,
        bakaze: Tile.South,
        jikaze: Tile.East,
        allow_double_yakuman: true,
      },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBe(3) // 四暗刻単騎(ダブル役満=2) + 天和(1)
    expect(r.yaku[Yaku.SuuankouTanki]).toBe(26)
    expect(r.yaku[Yaku.Tenhou]).toBe(13)
  })

  it('天和 + 純正九蓮宝燈 (allow_double_yakuman) -> 3倍役満として複合する', () => {
    const r = calc({
      closed_part: [
        Tile.P1, Tile.P1, Tile.P1,
        Tile.P2, Tile.P3, Tile.P4, Tile.P5, Tile.P6, Tile.P7, Tile.P8,
        Tile.P9, Tile.P9, Tile.P9, Tile.P9,
      ],
      open_part: [],
      options: {
        first_take: true,
        bakaze: Tile.South,
        jikaze: Tile.East,
        allow_double_yakuman: true,
      },
    })
    expect(r.is_agari).toBe(true)
    expect(r.yakuman).toBe(3) // 純正九蓮宝燈(ダブル役満=2) + 天和(1)
    expect(r.yaku[Yaku.Chuurenpoto9Sides]).toBe(26)
    expect(r.yaku[Yaku.Tenhou]).toBe(13)
  })

  // ---------- #24 共通役牌「役牌 北」の実装が依存するエンジン挙動 ----------
  // 北を役牌にするオプションはないため、風スロット (bakaze/jikaze) の一方に北を入れて
  // エンジン自身に役牌として計算させる。以下はその前提条件を固定するもの。

  /** 234m 567m 2p3p+[4p]ロン + 指定の3枚1組 + 指定の雀頭 */
  function ronHand(set: number[], pair: number[], o: Record<string, unknown>) {
    return calc({
      closed_part: [Tile.M2, Tile.M3, Tile.M4, Tile.M5, Tile.M6, Tile.M7, Tile.P2, Tile.P3,
        ...set, ...pair] as never,
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South, tile_discarded_by_someone: Tile.P4, ...o },
    })
  }
  const HAKU3 = [Tile.Haku, Tile.Haku, Tile.Haku]
  const NORTH3 = [Tile.North, Tile.North, Tile.North]

  it('符は10符単位に切り上げて返る (自前で+2符すると二重丸めになる)', () => {
    // 20符 + 門前ロン10符 + 白の暗刻(幺九牌)8符 = 38符 -> 40符
    const r = ronHand(HAKU3, [Tile.East, Tile.East], { bakaze: Tile.North, jikaze: Tile.West })
    expect(r.is_agari).toBe(true)
    expect(r.fu).toBe(40)
  })

  it('役牌の雀頭は+2符、連風牌の雀頭は+4符 (10符単位の丸めをまたぐ)', () => {
    // 上と同じ38符の手で雀頭を東東にし、東の役牌性だけを変える
    const single = ronHand(HAKU3, [Tile.East, Tile.East], { bakaze: Tile.East, jikaze: Tile.West })
    expect(single.fu).toBe(40) // 38 + 2 = 40
    const double = ronHand(HAKU3, [Tile.East, Tile.East], { bakaze: Tile.East, jikaze: Tile.East })
    expect(double.fu).toBe(50) // 38 + 4 = 42 -> 50
  })

  it('風スロットに北を入れると北の刻子に役が付く (jikaze=49 / bakaze=45)', () => {
    // 北北北 + 白白 の手。北が役牌でなければ役なしになる
    expect(() => ronHand(NORTH3, [Tile.Haku, Tile.Haku], {})).toThrow(/no yaku/)
    const viaJikaze = ronHand(NORTH3, [Tile.Haku, Tile.Haku], { jikaze: Tile.North })
    expect(viaJikaze.yaku[Yaku.OwnWindNorth]).toBe(1)
    expect(viaJikaze.fu).toBe(40)
    const viaBakaze = ronHand(NORTH3, [Tile.Haku, Tile.Haku], { bakaze: Tile.North })
    expect(viaBakaze.yaku[Yaku.RoundWindNorth]).toBe(1)
    expect(viaBakaze.fu).toBe(40)
  })

  it('disabled_yaku に45を含めると「場風 北」も消える (場風スロット利用時は45を残す必要がある)', () => {
    const opts = { bakaze: Tile.North, disabled_yaku: [42, 43, 44, 45] }
    expect(() => ronHand(NORTH3, [Tile.Haku, Tile.Haku], opts)).toThrow(/no yaku/)
    const kept = ronHand(NORTH3, [Tile.Haku, Tile.Haku], {
      bakaze: Tile.North,
      disabled_yaku: [42, 43, 44],
    })
    expect(kept.yaku[Yaku.RoundWindNorth]).toBe(1)
  })

  it('差し替えるスロットの選び方で雀頭符が変わる (枚数2枚の風は退避させられない)', () => {
    // 234m 567m 2p[3p]4p 北北北 南南 を嵌張ロン。自風=南で南南が雀頭 (2枚)
    const hand = [Tile.M2, Tile.M3, Tile.M4, Tile.M5, Tile.M6, Tile.M7, Tile.P2, Tile.P4,
      ...NORTH3, Tile.South, Tile.South]
    const run = (o: Record<string, unknown>) =>
      calc({
        closed_part: hand as never,
        open_part: [],
        options: { bakaze: Tile.East, jikaze: Tile.South, tile_discarded_by_someone: Tile.P3, ...o },
      })
    // 場風スロットを退避: 自風=南 が残るので南南の雀頭符+2が生きる (20+10+8+2+2=42 -> 50符)
    expect(run({ bakaze: Tile.North }).fu).toBe(50)
    // 自風スロットを退避: 南が役牌でなくなり雀頭符を失う (20+10+8+2=40符)
    expect(run({ jikaze: Tile.North }).fu).toBe(40)
  })

  it('七対子の北2枚は雀頭符が付かない (25符固定・差し替えは無害)', () => {
    // 1m1m 9m9m 1p1p 3p3p 5p5p 北北 + 7s[7s]ロン
    const hand = [Tile.M1, Tile.M1, Tile.M9, Tile.M9, Tile.P1, Tile.P1, Tile.P3, Tile.P3,
      Tile.P5, Tile.P5, Tile.North, Tile.North, Tile.S7]
    const run = (o: Record<string, unknown>) =>
      calc({
        closed_part: hand as never,
        open_part: [],
        options: { bakaze: Tile.East, jikaze: Tile.South, tile_discarded_by_someone: Tile.S7, ...o },
      })
    expect(run({}).fu).toBe(25)
    expect(run({ jikaze: Tile.North }).fu).toBe(25)
    expect(run({ jikaze: Tile.North }).yaku[Yaku.Chiitoitsu]).toBe(2)
  })

  it('W立直は役ID29の2翻で返り、立直(36)は併記されない', () => {
    const r = ronHand(HAKU3, [Tile.Haku, Tile.Haku], { riichi: true, double_riichi: true })
    expect(r.yaku[Yaku.DaburuRiichi]).toBe(2)
    expect(r.yaku[Yaku.Riichi]).toBeUndefined()
  })

  // ---------- #24 お多福が依存する hairi の待ち列挙 ----------
  it('hairi は萬子の1〜4も待ちとして返す (お多福の面張数が狂わないこと)', () => {
    // 2m3m 234p 567p 234s 9s9s -> 1m/4m待ち
    const r = calc({
      closed_part: [Tile.M2, Tile.M3, Tile.P2, Tile.P3, Tile.P4, Tile.P5, Tile.P6, Tile.P7,
        Tile.S2, Tile.S3, Tile.S4, Tile.S9, Tile.S9],
      open_part: [],
      options: { bakaze: Tile.East, jikaze: Tile.South },
      calc_hairi: true,
    })
    expect(r.hairi?.now).toBe(0)
    // hairi の牌IDは0始まりなので +1 して比較する (backend.ts の補正と同じ)
    expect(r.hairi?.wait.map((t) => t + 1).sort((a, b) => a - b)).toEqual([1, 4])
  })
})
