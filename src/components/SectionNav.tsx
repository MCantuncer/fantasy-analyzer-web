import {
  ArrowsLeftRight,
  ChatCircleDots,
  Crosshair,
  DotsThreeOutline,
  Lightning,
  Newspaper,
  Pulse,
  Television,
  Trophy,
  UsersThree,
  type Icon,
} from '@phosphor-icons/react'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { useEscapeLayer } from '../lib/escapeStack'
import './SectionNav.css'

export interface Section {
  id: string
  label: string
}

/** One icon per section: outline at rest, filled for the open one. */
const ICON: Record<string, Icon> = {
  moves: Lightning,
  park: ArrowsLeftRight,
  'trade-for': Crosshair,
  team: UsersThree,
  league: Trophy,
  overview: Trophy,
  scores: Television,
  news: Newspaper,
  chat: ChatCircleDots,
  feed: Pulse,
}

/** Short names for the phone's bottom bar, where five items share 360px. */
const SHORT: Record<string, string> = {
  park: 'Trades',
  'trade-for': 'Trade For',
  team: 'Team',
  news: 'News',
  chat: 'Chat',
  feed: 'Feed',
  overview: 'League',
}

/** The bottom bar keeps four sections in reach; the rest sit behind More. */
const PHONE_FIRST = ['moves', 'park', 'team', 'league']

/**
 * Sections the bottom bar folds into another one: Trade For is reached from the Trades segment
 * (Trade Park · Trade For · Check a Trade), so it leaves More and lights Trades while it is open.
 */
const BAR_ALIAS: Record<string, string> = { 'trade-for': 'park' }

function SectionIcon({ id, active, size }: { id: string; active: boolean; size: number }) {
  const I = ICON[id]
  return I ? <I className="sn-ic" size={size} weight={active ? 'fill' : 'regular'} aria-hidden="true" /> : null
}

/**
 * The section tabs: a row of icon + label tabs under the top bar on wider screens, and a
 * fixed bottom bar on phones (four sections plus More). Both drive the same tab state.
 */
export function SectionNav({
  sections,
  active,
  onSelect,
  tabsRef,
  trailing,
  barTrailing,
  ember = null,
}: {
  sections: readonly Section[]
  active: string
  onSelect: (id: string) => void
  tabsRef?: Ref<HTMLElement>
  /** Pinned after the tabs, outside their scroller (the player search key). */
  trailing?: ReactNode
  /** The same for the phone's bottom bar, after More. */
  barTrailing?: ReactNode
  /** The section a link brought you from (Doorlight): its tab keeps a dim ember. */
  ember?: string | null
}) {
  const row = useRef<HTMLDivElement>(null)
  // Tabs that run under the pinned key fade out at the edge rather than being cut.
  useEffect(() => {
    const nav = row.current?.querySelector<HTMLElement>('.sn-tabs')
    if (!nav || typeof ResizeObserver === 'undefined') return
    const check = () => nav.classList.toggle('sn-ovf', nav.scrollWidth > nav.clientWidth + 1)
    const ro = new ResizeObserver(check)
    ro.observe(nav)
    check()
    return () => ro.disconnect()
  }, [sections.length])
  return (
    <>
      <div ref={row} className="sn-row">
        <nav ref={tabsRef} className="tabs sn-tabs" role="tablist" aria-label="Sections">
          {sections.map((t) => (
            <button
              key={t.id}
              id={`tab-${t.id}`}
              role="tab"
              className="tab"
              aria-selected={active === t.id}
              aria-controls={`panel-${t.id}`}
              data-ember={ember === t.id && active !== t.id ? '' : undefined}
              onClick={() => onSelect(t.id)}
            >
              <SectionIcon id={t.id} active={active === t.id} size={17} />
              {t.label}
            </button>
          ))}
        </nav>
        {trailing}
      </div>
      {/* On the page body, not in the sticky top bar's stacking context, so it layers over toasts. */}
      {createPortal(
        <BottomBar sections={sections} active={active} onSelect={onSelect} trailing={barTrailing} ember={ember} />,
        document.body,
      )}
    </>
  )
}

function BottomBar({
  sections,
  active,
  onSelect,
  trailing,
  ember,
}: {
  sections: readonly Section[]
  active: string
  onSelect: (id: string) => void
  trailing?: ReactNode
  ember: string | null
}) {
  const [open, setOpen] = useState(false)
  const bar = useRef<HTMLElement>(null)
  // An aliased section leaves the bar only when the section it folds into is there to reach it.
  const has = (id: string | undefined) => sections.some((s) => s.id === id)
  const shown = sections.filter((s) => !has(BAR_ALIAS[s.id]))
  const lit = has(BAR_ALIAS[active]) ? BAR_ALIAS[active] : active
  // Five or fewer sections fit as they are; more keep the first four and fold the rest into More.
  const first = shown.length <= 5 ? shown : PHONE_FIRST.flatMap((id) => shown.filter((s) => s.id === id))
  const rest = shown.length <= 5 ? [] : shown.filter((s) => !first.includes(s))
  const moreActive = rest.some((s) => s.id === lit)
  const glow = ember && (has(BAR_ALIAS[ember]) ? BAR_ALIAS[ember] : ember)
  const emberAt = (id: string) => (glow === id && lit !== id ? '' : undefined)
  const moreEmber = !moreActive && rest.some((s) => s.id === glow) ? '' : undefined

  useEffect(() => {
    if (!open) return
    const close = (e: Event) => {
      if (!bar.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  useEscapeLayer(open, () => setOpen(false))

  const pick = (id: string) => {
    setOpen(false)
    onSelect(id)
    window.scrollTo?.({ top: 0 })
  }

  return (
    <nav ref={bar} className="sn-bar" aria-label="Sections">
      {open && (
        <ul className="sn-more" id="sn-more">
          {rest.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="sn-more-item"
                aria-current={lit === s.id ? 'page' : undefined}
                onClick={() => pick(s.id)}
              >
                <SectionIcon id={s.id} active={lit === s.id} size={20} />
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {first.map((s) => (
        <button
          key={s.id}
          type="button"
          className="sn-item"
          aria-current={lit === s.id ? 'page' : undefined}
          data-ember={emberAt(s.id)}
          onClick={() => pick(s.id)}
        >
          <SectionIcon id={s.id} active={lit === s.id} size={22} />
          <span>{SHORT[s.id] ?? s.label}</span>
        </button>
      ))}
      {rest.length > 0 && (
        <button
          type="button"
          className="sn-item"
          aria-expanded={open}
          aria-controls="sn-more"
          aria-current={moreActive ? 'page' : undefined}
          data-ember={moreEmber}
          onClick={() => setOpen((o) => !o)}
        >
          <DotsThreeOutline className="sn-ic" size={22} weight={moreActive || open ? 'fill' : 'regular'} aria-hidden="true" />
          <span>{moreActive ? (SHORT[lit] ?? rest.find((s) => s.id === lit)?.label) : 'More'}</span>
        </button>
      )}
      {trailing}
    </nav>
  )
}
