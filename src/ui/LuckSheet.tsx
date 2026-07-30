// 「立直・偶然役関係」ボトムシート
// ツモ/ロンは切替式ではなく両方計算するため、嶺上開花(ツモ側)と搶槓(ロン側)は独立トグル

export interface LuckState {
  riichiState: 'none' | 'riichi' | 'double'
  /** オープンリーチ (立直/W立直と併用。ルールが対応している場合のみ) */
  openRiichi: boolean
  ippatsu: boolean
  /** 嶺上開花 (ツモ側の結果にのみ適用) */
  rinshan: boolean
  /** 搶槓 (ロン側の結果にのみ適用) */
  chankan: boolean
  /** 海底(ツモ側)/河底(ロン側) */
  lastTile: boolean
  /** 配牌時和了 (天和・地和)。ツモ限定で、他の立直・偶然役とは排他 */
  firstTake: boolean
  /** 振聴。お多福は「振聴なしで5面張以上」が条件なので、真ならお多福が付かない */
  furiten: boolean
  /**
   * ツモ時に支払う子の人数と、親が支払うか。
   * 一局で和了るのは1人だけなので画面からは設定させず、ルール (人数・支払い方式・自風)
   * から導出した値を入れる。三人麻雀ではこれがツモ損 (親+子1人 / 子2人) になる。
   */
  koPayers: number
  dealerPays: boolean
}

export function luckSummary(s: LuckState, hasOtafuku = false, isEast = false): string {
  const parts: string[] = []
  if (s.firstTake) parts.push(isEast ? '天和' : '地和')
  if (s.riichiState === 'riichi') parts.push(s.openRiichi ? 'オープンリーチ' : '立直')
  if (s.riichiState === 'double') parts.push(s.openRiichi ? 'オープンW立直' : 'W立直')
  if (s.riichiState !== 'none' && s.ippatsu) parts.push('一発')
  if (s.rinshan) parts.push('嶺上')
  if (s.chankan) parts.push('搶槓')
  if (s.lastTile) parts.push('海底/河底')
  if (hasOtafuku && s.furiten) parts.push('振聴')
  return parts.length > 0 ? parts.join('・') : 'なし'
}

export function LuckSheet({
  state,
  patch,
  hasOpenMeld,
  hasAnyMeld,
  isEast,
  allowOpenRiichi,
  hasOtafuku,
  onClose,
}: {
  state: LuckState
  patch: (p: Partial<LuckState>) => void
  hasOpenMeld: boolean
  /** 副露 (暗槓含む) が1つでもあるか。天和・地和は副露があると成立しない */
  hasAnyMeld: boolean
  /** 自風が東家か (天和/地和のラベル切り替えに使用) */
  isEast: boolean
  /** オープンリーチのあるルールか */
  allowOpenRiichi: boolean
  /** お多福のあるルールか (振聴トグルの表示可否) */
  hasOtafuku: boolean
  onClose: () => void
}) {
  const riichiOn = state.riichiState !== 'none'
  const firstTakeOn = state.firstTake
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-title">
          <span>立直・偶然役</span>
          <button className="text-btn" onClick={onClose}>
            完了
          </button>
        </div>
        <div className="seg-row">
          <span className="seg-label">立直</span>
          <div className="seg">
            <button
              className={state.riichiState === 'none' ? 'on' : ''}
              disabled={firstTakeOn}
              onClick={() => patch({ riichiState: 'none', ippatsu: false, openRiichi: false })}
            >
              なし
            </button>
            <button
              className={state.riichiState === 'riichi' ? 'on' : ''}
              disabled={hasOpenMeld || firstTakeOn}
              onClick={() => patch({ riichiState: 'riichi' })}
            >
              立直
            </button>
            <button
              className={state.riichiState === 'double' ? 'on' : ''}
              disabled={hasOpenMeld || firstTakeOn}
              onClick={() => patch({ riichiState: 'double' })}
            >
              W立直
            </button>
          </div>
        </div>
        {allowOpenRiichi && (
          <div className="seg-row">
            <span className="seg-label">オープン</span>
            <div className="seg">
              <button
                className={riichiOn && state.openRiichi ? 'on' : ''}
                disabled={!riichiOn || firstTakeOn}
                onClick={() => patch({ openRiichi: !state.openRiichi })}
              >
                {state.riichiState === 'double' ? 'オープンダブルリーチ' : 'オープンリーチ'}
              </button>
            </div>
          </div>
        )}
        <div className="seg-row">
          <span className="seg-label">偶然役</span>
          <div className="seg wrap">
            <button
              className={riichiOn && state.ippatsu ? 'on' : ''}
              disabled={!riichiOn || firstTakeOn}
              onClick={() => patch({ ippatsu: !state.ippatsu })}
            >
              一発
            </button>
            <button
              className={state.rinshan ? 'on' : ''}
              disabled={firstTakeOn}
              onClick={() => patch({ rinshan: !state.rinshan })}
            >
              嶺上開花
            </button>
            <button
              className={state.chankan ? 'on' : ''}
              disabled={firstTakeOn}
              onClick={() => patch({ chankan: !state.chankan })}
            >
              搶槓
            </button>
            <button
              className={state.lastTile ? 'on' : ''}
              disabled={firstTakeOn}
              onClick={() => patch({ lastTile: !state.lastTile })}
            >
              海底/河底
            </button>
            <button
              className={firstTakeOn ? 'on' : ''}
              disabled={hasAnyMeld}
              onClick={() =>
                patch(
                  firstTakeOn
                    ? { firstTake: false }
                    : {
                        firstTake: true,
                        riichiState: 'none',
                        openRiichi: false,
                        ippatsu: false,
                        rinshan: false,
                        chankan: false,
                        lastTile: false,
                      },
                )
              }
            >
              {isEast ? '天和' : '地和'}
            </button>
          </div>
        </div>
        {hasOtafuku && (
          <div className="seg-row">
            <span className="seg-label">振聴</span>
            <div className="seg">
              <button
                className={state.furiten ? 'on' : ''}
                onClick={() => patch({ furiten: !state.furiten })}
              >
                振聴 (お多福なし)
              </button>
            </div>
          </div>
        )}
        <p className="sheet-note">
          天和・地和はツモ和了のみ計算します(ロン側は非表示)。
          嶺上開花はツモ側、搶槓はロン側の結果にのみ反映されます。
          {hasOtafuku &&
            'お多福は振聴なしが条件のため、振聴をONにするとお多福が付きません(ロンは振聴では和了できないため、ロン側は参考表示です)。'}
        </p>
      </div>
    </div>
  )
}
