import { createContext, useContext, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { ArrowDown, ArrowUp } from '@phosphor-icons/react'
import { catKey, linked } from '../lib/linked'
import { ratio } from '../lib/scores'
import type { StatLine } from '../lib/statLine'
import { STAT_COLUMNS, statCategory, type StatColumn } from '../lib/statOrder'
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

/** The column the sheet is sorted by, if any: its figures stand in full ink down the sheet. */
const LitColumn = createContext<StatColumn | null>(null)

/** A sheet whose stat names sort it: the column it is sorted by, which way, and what a tap on a name does. */
export interface SheetSort {
  column: StatColumn | null
  dir: 'desc' | 'asc'
  onSort: (column: StatColumn) => void
  /** The button's title: "Sort by rebounds". */
  title?: (column: StatColumn) => string
}

export function StatSheet({
  label,
  own = false,
  lit = null,
  className = '',
  children,
}: {
  /** What the table is, for screen readers: "Your lineup tonight". */
  label: string
  own?: boolean
  /** The column the rows are sorted by. */
  lit?: StatColumn | null
  className?: string
  children: ReactNode
}) {
  return (
    <OwnColumn.Provider value={own}>
      <LitColumn.Provider value={lit}>
        <div className={`ss${own ? ' ss-own' : ''}${className ? ` ${className}` : ''}`} role="table" aria-label={label}>
          {children}
        </div>
      </LitColumn.Provider>
    </OwnColumn.Provider>
  )
}

/**
 * The column names. `lead` and `own` name the first two columns where the page wants them named. `linked`
 * ties each stat's name to its category everywhere on the page (minutes are no category). With `sort`, each
 * stat's name is a button that sorts the sheet by it.
 */
export function StatHead({
  lead,
  own,
  linked: tied = false,
  sort,
}: {
  lead?: ReactNode
  own?: ReactNode
  linked?: boolean
  sort?: SheetSort
}) {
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
        const on = sort?.column === c
        return (
          <span
            key={c}
            className={c === 'MIN' ? 'ss-c ss-min' : `ss-c${on ? ' ss-lit' : ''}`}
            role="columnheader"
            aria-sort={on ? (sort.dir === 'desc' ? 'descending' : 'ascending') : undefined}
            {...(category ? linked(catKey(category)) : {})}
          >
            {sort && c !== 'MIN' ? (
              <button type="button" className="ss-sort" title={sort.title?.(c)} onClick={() => sort.onSort(c)}>
                {c}
                {on &&
                  (sort.dir === 'desc' ? (
                    <ArrowDown size={10} weight="bold" aria-hidden="true" />
                  ) : (
                    <ArrowUp size={10} weight="bold" aria-hidden="true" />
                  ))}
              </button>
            ) : (
              c
            )}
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

/**
 * One row: who it is, and the ten figures. `line` is null for someone who has not played: the row keeps its
 * place in the grid and shows no figures. A `total` row prints its minutes without the strip.
 */
export function StatRow({
  who,
  own,
  line,
  total = false,
  className = '',
  style,
  ...rest
}: {
  who: ReactNode
  own?: ReactNode
  line: StatLine | null
  total?: boolean
  className?: string
  style?: CSSProperties
} & Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'children'>) {
  const hasOwn = useContext(OwnColumn)
  const lit = useContext(LitColumn)
  const l = line
  const cls = ['ss-r', total && 'ss-tot', !l && 'ss-nostat', className].filter(Boolean).join(' ')
  const cell = (key: StatColumn, zero: boolean, main: ReactNode, under?: ReactNode, extra = '') => (
    <span key={key} className={`ss-c num${zero ? ' ss-z' : ''}${key === lit ? ' ss-lit' : ''}${extra}`} role="cell">
      {main}
      {under}
    </span>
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
      <span className="ss-c ss-min num" role="cell">
        {l && !total && <i className="ss-tr" aria-hidden="true" />}
        {l && <b>{l.min}</b>}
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
    </div>
  )
}
