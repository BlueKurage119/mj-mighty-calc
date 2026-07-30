import { describe, expect, it } from 'vitest'
import {
  PRESETS,
  defaultKoPayers,
  maxKoPayersFor,
  roundWindsFor,
  seatWindsFor,
} from '../src/core/options'
import { EAST, NORTH, SOUTH, WEST } from '../src/core/tiles'

const dotou = PRESETS.dotou.options
const shura = PRESETS.shura.options
const hidden = PRESETS.hidden.options

describe('seatWindsFor', () => {
  it('四人麻雀は東南西北、三人麻雀は北家がいないので東南西', () => {
    expect(seatWindsFor(dotou)).toEqual([EAST, SOUTH, WEST, NORTH])
    expect(seatWindsFor(hidden)).toEqual([EAST, SOUTH, WEST])
  })
})

describe('roundWindsFor', () => {
  it('東風戦は東のみ', () => {
    expect(roundWindsFor(shura)).toEqual([EAST, SOUTH, WEST, NORTH])
    expect(roundWindsFor(hidden)).toEqual([EAST])
  })
})

describe('maxKoPayersFor / defaultKoPayers', () => {
  it('親なし方式は全員が子なので他家全員が支払う', () => {
    expect(maxKoPayersFor(dotou, false)).toBe(3)
    expect(defaultKoPayers(dotou, EAST)).toBe(3)
    expect(defaultKoPayers(dotou, SOUTH)).toBe(3)
  })

  it('通常方式・四人麻雀: 親は3人、子は親を除いた2人', () => {
    expect(defaultKoPayers(shura, EAST)).toBe(3)
    expect(defaultKoPayers(shura, SOUTH)).toBe(2)
  })

  it('通常方式・三人麻雀 (ツモ損): 親は子2人、子は親+子1人', () => {
    expect(defaultKoPayers(hidden, EAST)).toBe(2)
    expect(defaultKoPayers(hidden, SOUTH)).toBe(1)
    expect(defaultKoPayers(hidden, WEST)).toBe(1)
  })

  it('対局人数を4→3に変えると支払い人数の上限が1人減る (親なし方式でも)', () => {
    // 親なし方式ではツモ払いUIが非表示なので、人数変更時に作り直さないと
    // koPayers が古い値のまま残りツモの合計が過大になる (PR #27 P1)
    expect(maxKoPayersFor({ ...dotou, playerCount: 4 }, false)).toBe(3)
    expect(maxKoPayersFor({ ...dotou, playerCount: 3 }, false)).toBe(2)
    // 通常方式でも同様
    expect(maxKoPayersFor({ ...shura, playerCount: 3 }, true)).toBe(2)
    expect(maxKoPayersFor({ ...shura, playerCount: 3 }, false)).toBe(1)
  })

  it('支払い方式を通常→親なしに変えると子の支払い人数が増える', () => {
    // 通常方式の子 (親+子1人) から親なし方式に変えると他家全員が子として払う
    expect(maxKoPayersFor(hidden, false)).toBe(1)
    expect(maxKoPayersFor({ ...hidden, payment: 'no-dealer' }, false)).toBe(2)
  })
})
