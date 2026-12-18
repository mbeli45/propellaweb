import React, { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { useBottomSheet } from '@/contexts/BottomSheetContext'
import { countSearchMatches, type SearchFilters, type SearchMode, type SearchSort } from '@/hooks/useSearch'
import { isAvailabilityStale } from '@/hooks/usePropertyAvailability'
import { rentPrices } from '@/components/listing/listingFormat'
import type { PropertyData } from '@/components/PropertyCard'
import './FilterSheet.css'

/** What the sheet edits. Prices are per month in Rent mode, totals otherwise. */
export interface SheetFilters {
  mode: SearchMode | null
  propertyType: string[]
  category: string[]
  minPrice: number | null
  maxPrice: number | null
  bedrooms: number | null
  verifiedOnly: boolean
}

export const EMPTY_SHEET: SheetFilters = {
  mode: null,
  propertyType: [],
  category: [],
  minPrice: null,
  maxPrice: null,
  bedrooms: null,
  verifiedOnly: false,
}

export function toSearchFilters(f: SheetFilters, sort?: SearchSort): SearchFilters {
  return {
    mode: f.mode ?? undefined,
    propertyType: f.mode === 'land' ? [] : f.propertyType,
    category: f.category,
    minPrice: f.minPrice ?? undefined,
    maxPrice: f.maxPrice ?? undefined,
    bedrooms: f.mode === 'land' ? undefined : f.bedrooms ?? undefined,
    verifiedOnly: f.verifiedOnly || undefined,
    sort,
  }
}

/**
 * Number of things narrowing the search, for the badge on the Filters button.
 * The mode is left out: the Home tabs already show it.
 */
export function activeFilterCount(f: SheetFilters) {
  return (
    f.propertyType.length +
    f.category.length +
    (f.minPrice || f.maxPrice ? 1 : 0) +
    (f.bedrooms ? 1 : 0) +
    (f.verifiedOnly ? 1 : 0)
  )
}

/**
 * The sheet's rules applied to a list already in memory (Explore), matching
 * the server query in useSearch: rent compared per month, "2" bedrooms meaning
 * two or more, verified meaning confirmed available in the last 14 days.
 */
export function matchesSheet(p: PropertyData, f: SheetFilters): boolean {
  const land = p.property_type === 'land'
  if (p.type === 'stay') return false
  if (f.mode === 'rent' && p.type !== 'rent') return false
  if (f.mode === 'buy' && (p.type !== 'sale' || land)) return false
  if (f.mode === 'land' && !land) return false
  if (f.mode !== 'land' && f.propertyType.length && !f.propertyType.includes(p.property_type || '')) return false
  if (f.category.length && !f.category.includes(p.category)) return false
  const price = f.mode === 'rent' ? rentPrices(p).monthlyPrice : p.price
  if (f.minPrice && price < f.minPrice) return false
  if (f.maxPrice && price > f.maxPrice) return false
  if (f.mode !== 'land' && f.bedrooms && (p.bedrooms || 0) < f.bedrooms) return false
  if (f.verifiedOnly && isAvailabilityStale(p.availability_confirmed_at)) return false
  return true
}

const TYPES: Record<SearchMode, string[]> = {
  rent: ['single_room', 'studio', 'apartment', 'house', 'shop'],
  buy: ['apartment', 'house', 'shop'],
  land: [],
}
const STANDING = ['budget', 'standard', 'premium', 'luxury']
const K = 1000
const M = 1000000
const PRESETS: Record<'rent' | 'total', [number | null, number | null][]> = {
  rent: [[null, 50 * K], [50 * K, 100 * K], [100 * K, 200 * K], [200 * K, 500 * K], [500 * K, null]],
  total: [[null, 15 * M], [15 * M, 40 * M], [40 * M, 100 * M], [100 * M, null]],
}

/** "50K", "1.5M": short labels for the preset chips. */
export function shortMoney(n: number) {
  if (n >= M) return `${String(Math.round((n / M) * 10) / 10)}M`
  if (n >= K) return `${Math.round(n / K)}K`
  return String(n)
}
const spaced = (n: number | null) => (n ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '')
const digits = (s: string) => {
  const n = parseInt(s.replace(/\D/g, ''), 10)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Dialog shell shared by the filter and sort sheets: centered on desktop, a bottom sheet on phones. */
function Sheet({ visible, onClose, labelledBy, children, className = '' }: {
  visible: boolean
  onClose: () => void
  labelledBy: string
  children: React.ReactNode
  className?: string
}) {
  const { setBottomSheetOpen } = useBottomSheet()
  // Callers pass inline handlers; a ref keeps this effect to open and close only.
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!visible) return
    document.body.style.overflow = 'hidden'
    setBottomSheetOpen(window.innerWidth <= 768)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeRef.current() }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = 'unset'
      setBottomSheetOpen(false)
      window.removeEventListener('keydown', onKey)
    }
  }, [visible, setBottomSheetOpen])
  if (!visible) return null
  return (
    <div className="fs-overlay" onClick={onClose}>
      <div
        className={`fs-sheet ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export default function FilterSheet({
  visible,
  term,
  initial,
  onClose,
  onApply,
  countMatches,
}: {
  visible: boolean
  /** The words in the search field, so the count matches what Apply will show. */
  term: string
  /** Counts from a list in memory instead of asking the server (Explore). */
  countMatches?: (draft: SheetFilters) => number
  initial: SheetFilters
  onClose: () => void
  onApply: (next: SheetFilters) => void
}) {
  const { t } = useLanguage()
  const [draft, setDraft] = useState<SheetFilters>(initial)
  const [count, setCount] = useState<number | null>(null)
  const [counting, setCounting] = useState(false)
  const countId = useRef(0)

  useEffect(() => {
    if (visible) setDraft(initial.mode ? initial : { ...initial, mode: 'rent' })
  }, [visible, initial])

  // Live count, 300 ms after the last change.
  useEffect(() => {
    if (!visible) return
    const id = ++countId.current
    if (countMatches) {
      setCount(countMatches(draft))
      setCounting(false)
      return
    }
    setCounting(true)
    const timer = setTimeout(() => {
      countSearchMatches(term, toSearchFilters(draft))
        .then((n) => { if (id === countId.current) setCount(n) })
        .catch(() => { if (id === countId.current) setCount(null) })
        .finally(() => { if (id === countId.current) setCounting(false) })
    }, 300)
    return () => clearTimeout(timer)
  }, [visible, term, draft, countMatches])

  const set = (patch: Partial<SheetFilters>) => setDraft((d) => ({ ...d, ...patch }))
  const toggleIn = (key: 'propertyType' | 'category', value: string) =>
    setDraft((d) => ({ ...d, [key]: d[key].includes(value) ? d[key].filter((v) => v !== value) : [...d[key], value] }))
  const setMode = (mode: SearchMode | null) =>
    // Prices and types mean different things per mode, so they start over.
    setDraft((d) => (d.mode === mode ? d : { ...d, mode, propertyType: [], minPrice: null, maxPrice: null }))

  const mode = draft.mode
  const presets = mode === 'rent' ? PRESETS.rent : mode ? PRESETS.total : []
  const priceTitle = mode === 'rent' ? t('searchSheet.monthlyRent') : mode === 'land' ? t('searchSheet.landPrice') : t('searchSheet.salePrice')
  const presetLabel = ([lo, hi]: [number | null, number | null]) =>
    lo === null ? `< ${shortMoney(hi!)}` : hi === null ? `${shortMoney(lo)}+` : t('searchSheet.range', { min: shortMoney(lo), max: shortMoney(hi) })

  const chip = (key: string, label: string, selected: boolean, onClick: () => void) => (
    <button
      type="button"
      key={key}
      onClick={onClick}
      className={`fs-chip${selected ? ' on' : ''}`}
      role="checkbox"
      aria-checked={selected}
    >
      {selected && <Check size={14} aria-hidden="true" />}
      {label}
    </button>
  )

  const buttonLabel = counting && count === null
    ? t('searchSheet.showHomes')
    : count === 0
      ? t('searchSheet.noMatch')
      : count === null
        ? t('searchSheet.showHomes')
        : count === 1 ? t('searchSheet.showOne') : t('searchSheet.showMany', { n: count })

  return (
    <Sheet visible={visible} onClose={onClose} labelledBy="fs-title">
      <div className="fs-head">
        <h2 id="fs-title">{t('searchSheet.title')}</h2>
        <button type="button" className="fs-close" onClick={onClose} aria-label={t('common.close')}>
          <X size={22} />
        </button>
      </div>

      <div className="fs-body">
        {/* Rent | Buy | Land: everything below follows the mode. */}
        <div className="fs-segment" role="radiogroup" aria-label={t('searchSheet.title')}>
          {(['rent', 'buy', 'land'] as SearchMode[]).map((m) => {
            const on = mode === m
            return (
              <button
                type="button"
                key={m}
                role="radio"
                aria-checked={on}
                className={`fs-segment-item${on ? ' on' : ''}`}
                onClick={() => setMode(m)}
              >
                {t(`searchSheet.modes.${m}`)}
              </button>
            )
          })}
        </div>

        {mode && TYPES[mode].length > 0 && (
          <>
            <p className="fs-label" id="fs-types">{t('searchSheet.propertyType')}</p>
            <div className="fs-chips" role="group" aria-labelledby="fs-types">
              {TYPES[mode].map((type) =>
                chip(type, t(`listing.types.${type}`), draft.propertyType.includes(type), () => toggleIn('propertyType', type)),
              )}
            </div>
          </>
        )}

        <p className="fs-label" id="fs-standing">{t('searchSheet.standing')}</p>
        <div className="fs-chips" role="group" aria-labelledby="fs-standing">
          {STANDING.map((c) => chip(c, t(`listing.standing.${c}`), draft.category.includes(c), () => toggleIn('category', c)))}
        </div>

        {mode ? (
          <>
            <p className="fs-label">{priceTitle}</p>
            <div className="fs-price-row">
              {(['minPrice', 'maxPrice'] as const).map((key) => (
                <label key={key} className="fs-price-field">
                  <input
                    value={spaced(draft[key])}
                    onChange={(e) => set({ [key]: digits(e.target.value) } as Partial<SheetFilters>)}
                    placeholder={key === 'minPrice' ? '0' : t('searchSheet.noMax')}
                    inputMode="numeric"
                    aria-label={key === 'minPrice' ? t('searchSheet.min') : t('searchSheet.max')}
                  />
                  <span>FCFA</span>
                </label>
              ))}
            </div>
            <div className="fs-chips" style={{ marginTop: 8 }}>
              {presets.map((p) => {
                const on = draft.minPrice === p[0] && draft.maxPrice === p[1]
                return chip(`${p[0]}-${p[1]}`, presetLabel(p), on, () =>
                  set(on ? { minPrice: null, maxPrice: null } : { minPrice: p[0], maxPrice: p[1] }),
                )
              })}
            </div>
          </>
        ) : (
          <p className="fs-hint">{t('searchSheet.pickMode')}</p>
        )}

        {mode !== 'land' && (
          <>
            <p className="fs-label" id="fs-beds">{t('searchSheet.bedrooms')}</p>
            <div className="fs-chips" role="radiogroup" aria-labelledby="fs-beds">
              {[1, 2, 3, 4, 5].map((n) => {
                const on = draft.bedrooms === n
                return (
                  <button
                    type="button"
                    key={n}
                    role="radio"
                    aria-checked={on}
                    aria-label={t('browse.bedsMin', { count: n })}
                    className={`fs-round${on ? ' on' : ''}`}
                    onClick={() => set({ bedrooms: on ? null : n })}
                  >
                    {n === 5 ? '5+' : n}
                  </button>
                )
              })}
            </div>
            <p className="fs-hint" style={{ marginTop: 4 }}>{t('searchSheet.bedroomsHint')}</p>
          </>
        )}

        <p className="fs-label">{t('searchSheet.more')}</p>
        {/* The whole row is the switch, not just the small knob. */}
        <button
          type="button"
          role="switch"
          aria-checked={draft.verifiedOnly}
          className="fs-toggle-row"
          onClick={() => set({ verifiedOnly: !draft.verifiedOnly })}
        >
          <span className="fs-toggle-text">
            <span className="fs-toggle-title">{t('searchSheet.verifiedOnly')}</span>
            <span className="fs-toggle-sub">{t('searchSheet.verifiedOnlyHint')}</span>
          </span>
          <span className={`fs-switch${draft.verifiedOnly ? ' on' : ''}`} aria-hidden="true"><span /></span>
        </button>
      </div>

      <div className="fs-footer">
        <button type="button" className="fs-reset" onClick={() => setDraft(EMPTY_SHEET)}>{t('searchSheet.reset')}</button>
        {/* The label is the live count, so it stays visible while counting. */}
        <button
          type="button"
          className="fs-apply"
          disabled={count === 0}
          aria-busy={counting}
          onClick={() => { onApply(draft); onClose() }}
        >
          {buttonLabel}
        </button>
      </div>
    </Sheet>
  )
}

/** Small sheet for the result order. */
export function SortSheet({
  visible,
  value,
  onClose,
  onChange,
}: {
  visible: boolean
  value: SearchSort
  onClose: () => void
  onChange: (v: SearchSort) => void
}) {
  const { t } = useLanguage()
  return (
    <Sheet visible={visible} onClose={onClose} labelledBy="fs-sort-title" className="fs-sheet--small">
      <div className="fs-head">
        <h2 id="fs-sort-title">{t('searchSheet.sortTitle')}</h2>
        <button type="button" className="fs-close" onClick={onClose} aria-label={t('common.close')}>
          <X size={22} />
        </button>
      </div>
      <div role="radiogroup" aria-labelledby="fs-sort-title" className="fs-sort-list">
        {(['newest', 'price_asc', 'price_desc'] as SearchSort[]).map((s) => (
          <button
            type="button"
            key={s}
            role="radio"
            aria-checked={value === s}
            className={`fs-sort-row${value === s ? ' on' : ''}`}
            onClick={() => { onChange(s); onClose() }}
          >
            <span>{t(`searchSheet.sort.${s}`)}</span>
            {value === s && <Check size={20} aria-hidden="true" />}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
