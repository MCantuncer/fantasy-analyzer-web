import { createContext, useContext, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { CaretDown, CaretUp } from '@phosphor-icons/react'
import { catKey, linked } from '../lib/linked'
import { ratio } from '../lib/scores'
import type { StatLine } from '../lib/statLine'
import { STAT_COLUMNS, statCategory } from '../lib/statOrder'
import './StatSheet.css'

/*
 * The stat sheet (Hard Light): one ten-column grid for every lineup and box score, in the site's one column
 * order. A row is a name and its ten figures. Minutes are a strip of light that ends at its number, so
 * playing time compares down the column. Where the sheet is narrow (a phone, a side column) the ten sit
 * under the name as plain figures: nothing scrolls sideways. It is a table to a screen reader at any width.
 */

/** A full game: the minutes strip is read against it. */
const GAME_MINUTES = 48

/** Whether this sheet has the owner column (a box score does, your own lineup does not). */
const OwnColumn = createContext(false)

export function StatSheet({
  label,
  own = false,
  className = '',
  children,
}: {
  /** What the table is, for screen readers: "Your lineup tonight". */
  label: string
  own?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <OwnColumn.Provider value={own}>
      <div className={`ss${own ? ' ss-own' : ''}${className ? ` ${className}` : ''}`} role="table" aria-label={label}>
        {children}
      </div>
    </OwnColumn.Provider>
  )
}

/**
 * The column names. `lead` and `own` name the first two columns where the page wants them named. `linked`
 * ties each stat's name to its category everywhere on the page (minutes are no category).
 */
export function StatHead({ lead, own, linked: tied = false }: { lead?: ReactNode; own?: ReactNode; linked?: boolean }) {
  const hasOwn = useContext(OwnColumn)
  return (
    <div className="ss-h" role="row">
      <span className="ss-who" role="columnheader">
        {lead ?? <span className="sr-only">Player</span>}
      </span>
      {hasOwn && (
        <span className="ss-ow" role="columnheader">
          {own ?? <span className="sr-only">Owner</span>}
        </span>
      )}
      {STAT_COLUMNS.map((c) => {
        const category = tied ? statCategory(c) : null
        return (
          <span key={c} className={c === 'MIN' ? 'ss-c ss-min' : 'ss-c'} role="columnheader" {...(category ? linked(catKey(category)) : {})}>
            {c}
          </span>
        )
      })}
    </div>
  )
}

/** Who a row is: the face, the name, and one quiet line under it (position, game state). */
export function StatWho({ face, name, sub }: { face?: ReactNode; name: ReactNode; sub?: ReactNode }) {
  return (
    <>
      {face}
      <span className="ss-nm">
        <b>{name}</b>
        {sub && <small>{sub}</small>}
      </span>
    </>
  )
}

/** Which way a figure moved the night's grade. */
export type StatDrive = 'up' | 'down'

const DRIVE_WORD: Record<StatDrive, string> = { up: ', helped most', down: ', hurt most' }

const signedInt = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}`

/**
 * One row: who it is, and the ten figures. `line` is null for someone who has not played: the row keeps its
 * place in the grid and shows no figures, or `note` in their place (words that run across the stat columns,
 * and sit under the name where the sheet is narrow). A `total` row prints its minutes without the strip.
 * `drives` puts a small caret on the figures that moved a finished night's grade (keyed by column), and
 * `minDelta` prints his minutes against his average under MIN.
 */
export function StatRow({
  who,
  own,
  line,
  total = false,
  note,
  drives,
  minDelta = null,
  className = '',
  style,
  ...rest
}: {
  who: ReactNode
  own?: ReactNode
  line: StatLine | null
  total?: boolean
  note?: ReactNode
  drives?: Map<string, StatDrive>
  minDelta?: number | null
  className?: string
  style?: CSSProperties
} & Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'children'>) {
  const hasOwn = useContext(OwnColumn)
  const l = line
  const words = !l && note != null
  const cls = ['ss-r', total && 'ss-tot', !l && 'ss-nostat', words && 'ss-words', className].filter(Boolean).join(' ')
  const cell = (key: string, zero: boolean, main: ReactNode, under?: ReactNode, extra = '') => {
    const d = l ? drives?.get(key) : undefined
    return (
      <span key={key} className={`ss-c num${zero && !d ? ' ss-z' : ''}${d ? ` ss-drv ss-drv-${d}` : ''}${extra}`} role="cell">
        {main}
        {d && <i aria-hidden="true">{d === 'up' ? <CaretUp weight="fill" /> : <CaretDown weight="fill" />}</i>}
        {under}
        {d && <span className="sr-only">{DRIVE_WORD[d]}</span>}
      </span>
    )
  }
  const figures = (
    <>
      <span className="ss-c ss-min num" role="cell">
        {l && !total && <i className="ss-tr" aria-hidden="true" />}
        {l && (
          <b>
            {l.min}
            {minDelta !== null && (
              <small className="ss-md">
                {signedInt(minDelta)}
                <span className="sr-only"> minutes against his average</span>
              </small>
            )}
          </b>
        )}
      </span>
      {cell('FG', !!l && l.fga === 0, l && `${l.fgm}/${l.fga}`, l && <small>{ratio(l.fgm, l.fga)}</small>)}
      {cell('FT', !!l && l.fta === 0, l && `${l.ftm}/${l.fta}`, l && <small>{ratio(l.ftm, l.fta)}</small>)}
      {cell('3PM', l?.tpm === 0, l?.tpm)}
      {cell('REB', l?.reb === 0, l?.reb)}
      {cell('AST', l?.ast === 0, l?.ast)}
      {cell('STL', l?.stl === 0, l?.stl)}
      {cell('BLK', l?.blk === 0, l?.blk)}
      {cell('TO', l?.to === 0, l?.to)}
      {cell('PTS', l?.pts === 0, l?.pts, undefined, ' ss-pts')}
    </>
  )
  return (
    <div
      {...rest}
      className={cls}
      role="row"
      style={l && !total ? ({ '--m': Math.min(1, l.min / GAME_MINUTES), ...style } as CSSProperties) : style}
    >
      <span className="ss-who" role="rowheader">
        {who}
      </span>
      {hasOwn && (
        <span className="ss-ow" role="cell">
          {own}
        </span>
      )}
      {words ? (
        <span className="ss-note" role="cell">
          {note}
        </span>
      ) : (
        figures
      )}
    </div>
  )
}
