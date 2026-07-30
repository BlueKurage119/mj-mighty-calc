// ルール設定 (揺れをトグル化) とプリセット
import type { TileSet } from './tiles'

export interface RuleOptions {
  /** 支払い方式: 怒涛の戦は親なし */
  payment: 'no-dealer' | 'standard'
  /** 対局人数。3 なら自風は東南西のみ・ツモ払い人数の既定が三麻のツモ損になる */
  playerCount: 3 | 4
  /** 使用牌 ('sanma' は二〜八萬を使わない) */
  tileSet: TileSet
  /** 場風役 (役牌:場風) を有効にするか */
  roundWindYaku: boolean
  /** 東風戦 (場風は東固定) */
  roundWindEastOnly: boolean
  /** 北を共通役牌「役牌 北」として扱うか */
  northYakuhai: boolean
  /** オープンリーチを扱うか */
  openRiichi: boolean
  /** お多福 (5面張以上で1種につき1飜。懸賞役扱い) */
  otafuku: boolean
  /** 万能牌がドラ相当牌になった場合にドラとして数えるか */
  almightyDora: 'none' | 'counted'
  /** 高目判定から裏ドラを除外するか (確定後の点数には裏ドラを加算) */
  rankingExcludesUra: boolean
  /** 高目判定からドラを全て除外するか */
  rankingExcludesDora: boolean
  /** 喰いタン */
  kuitan: boolean
  /** 切り上げ満貫 (いずれのルールもなし) */
  kiriage: boolean
  /** ダブル役満 */
  doubleYakuman: boolean
}

export type PresetId = 'dotou' | 'shura' | 'hidden'

export const PRESETS: Record<PresetId, { label: string; options: RuleOptions }> = {
  dotou: {
    label: '怒涛の戦',
    options: {
      payment: 'no-dealer',
      playerCount: 4,
      tileSet: 'all',
      roundWindYaku: false,
      roundWindEastOnly: false,
      northYakuhai: false,
      openRiichi: false,
      otafuku: false,
      almightyDora: 'none', // 万能牌はドラとして扱われない
      rankingExcludesUra: false,
      rankingExcludesDora: false,
      kuitan: true,
      kiriage: false,
      doubleYakuman: true,
    },
  },
  shura: {
    label: '万象修羅',
    options: {
      payment: 'standard',
      playerCount: 4,
      tileSet: 'all',
      roundWindYaku: true,
      roundWindEastOnly: false,
      northYakuhai: false,
      openRiichi: false,
      otafuku: false,
      almightyDora: 'counted', // 万能牌がドラ扱いなら+1翻
      rankingExcludesUra: true, // 高目判定は裏ドラを除いて行う
      rankingExcludesDora: false,
      kuitan: true,
      kiriage: false,
      doubleYakuman: true,
    },
  },
  hidden: {
    label: '隠し牌戦',
    options: {
      // 親あり。三麻のツモ損は playerCount 由来のツモ払い人数 (親+子1人 / 子2人) で表現する
      payment: 'standard',
      playerCount: 3,
      tileSet: 'sanma',
      roundWindYaku: true,
      roundWindEastOnly: true, // 東風戦
      northYakuhai: true, // 北は抜かず共通役牌
      openRiichi: true,
      otafuku: true,
      almightyDora: 'none', // 万能牌は仮想牌のためドラに数えない
      rankingExcludesUra: false,
      rankingExcludesDora: false,
      kuitan: true,
      kiriage: false,
      doubleYakuman: true,
    },
  },
}
