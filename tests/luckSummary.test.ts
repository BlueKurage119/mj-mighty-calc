import { describe, expect, it } from 'vitest'
import { luckSummary, type LuckState } from '../src/ui/LuckSheet'

const base: LuckState = {
  riichiState: 'none',
  openRiichi: false,
  ippatsu: false,
  rinshan: false,
  chankan: false,
  lastTile: false,
  firstTake: false,
  furiten: false,
  koPayers: 3,
  dealerPays: true,
}

describe('luckSummary', () => {
  it('何もなければ「なし」', () => {
    expect(luckSummary(base)).toBe('なし')
  })
  it('立直・偶然役を連結する', () => {
    expect(luckSummary({ ...base, riichiState: 'riichi', ippatsu: true })).toBe('立直・一発')
    expect(luckSummary({ ...base, riichiState: 'double', rinshan: true })).toBe('W立直・嶺上')
    expect(luckSummary({ ...base, chankan: true, lastTile: true })).toBe('搶槓・海底/河底')
  })
  it('一発は立直していないと表示しない', () => {
    expect(luckSummary({ ...base, ippatsu: true })).toBe('なし')
  })
  it('ツモ払いの人数は表示しない (一局で和了るのは1人だけなので画面から設定させない)', () => {
    expect(luckSummary({ ...base, koPayers: 1, dealerPays: false })).toBe('なし')
    expect(luckSummary({ ...base, koPayers: 2 })).toBe('なし')
  })
  it('firstTake: 東家なら天和、それ以外なら地和と表示する', () => {
    expect(luckSummary({ ...base, firstTake: true }, false, true)).toBe('天和')
    expect(luckSummary({ ...base, firstTake: true }, false, false)).toBe('地和')
  })
  it('オープン時は立直/W立直の表記を差し替える', () => {
    expect(luckSummary({ ...base, riichiState: 'riichi', openRiichi: true })).toBe('オープンリーチ')
    expect(luckSummary({ ...base, riichiState: 'double', openRiichi: true })).toBe('オープンW立直')
    // 立直していなければオープンは表示しない
    expect(luckSummary({ ...base, openRiichi: true })).toBe('なし')
    expect(luckSummary({ ...base, riichiState: 'riichi', openRiichi: true, ippatsu: true })).toBe(
      'オープンリーチ・一発',
    )
  })
  it('振聴はお多福のあるルールでのみ表示する', () => {
    expect(luckSummary({ ...base, furiten: true }, true)).toBe('振聴')
    expect(luckSummary({ ...base, furiten: true }, false)).toBe('なし')
    expect(luckSummary({ ...base, riichiState: 'riichi', furiten: true }, true)).toBe('立直・振聴')
  })
})
