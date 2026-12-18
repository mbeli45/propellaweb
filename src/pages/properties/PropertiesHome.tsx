import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowUpDown, Compass, Key, LandPlot, LayoutGrid, Map as MapIcon, SearchX, SlidersHorizontal, Star, Tag, User as UserIcon, X } from 'lucide-react'
import { useLanguage } from '@/contexts/I18nContext'
import { useHomeProperties } from '@/hooks/useProperties'
import { useSearch, type SearchMode, type SearchSort } from '@/hooks/useSearch'
import { useAgentVerification } from '@/hooks/useAgentVerification'
import FilterSheet, { EMPTY_SHEET, SheetFilters, SortSheet, activeFilterCount, shortMoney, toSearchFilters } from '@/components/search/FilterSheet'
import PropertyCard, { PropertyData } from '@/components/PropertyCard'
import PropertyFeedView from '@/components/PropertyFeedView'
import MarketSwitch from '@/components/MarketSwitch'
import {
  BrowseHead,
  BrowseTab,
  BrowseTabs,
  FloatingActions,
  LayoutToggle,
  Rail,
  RailItem,
  RailSkeleton,
  SearchPill,
  useCardLayout,
  useFeedSignal,
  useHomeView,
  useIsDesktop,
} from '@/components/browse/Browse'
import { PropertyCardSkeleton } from '@/components/skeletons'
import { Skeleton } from '@/components/ui/Skeleton'
import { StaysDoorway } from '@/pages/stays/StaysHome'
import { POPULAR_TOWNS, resolveTown } from '@/utils/towns'
import '../user/Home.css'
import '../HomeBrowse.css'
import './PropertiesHome.css'

type Deal = 'rent' | 'sale' | 'land'

const dealToMode = (d: Deal | null): SearchMode | null => (d === 'rent' ? 'rent' : d === 'sale' ? 'buy' : d === 'land' ? 'land' : null)
const modeToDeal = (m: SearchMode | null): Deal | null => (m === 'rent' ? 'rent' : m === 'buy' ? 'sale' : m === 'land' ? 'land' : null)
const isLand = (p: PropertyData) => p.property_type === 'land'

/**
 * Home → Properties (rent, sale and land), shared by guests and signed-in users:
 * one search pill whose filter button opens the filter sheet, All / For rent /
 * For sale / Land tabs, then rails by town. Typing, Enter, the tabs and the
 * sheet all drive one search query. Same design as the app.
 */
export default function PropertiesHome({ basePath, showAgents = false }: { basePath: '/user' | '/guest'; showAgents?: boolean }) {
  const { t } = useLanguage()
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()
  const { getTopVerifiedAgents } = useAgentVerification()
  const { featuredProperties, recentProperties, loading: homeLoading, error: homeError } = useHomeProperties()
  const {
    searchTerm,
    results,
    totalCount,
    hasMore,
    loading: searchLoading,
    error: searchError,
    search,
    clearSearch,
    loadMore,
    replaceFilters,
  } = useSearch()

  const [where, setWhere] = useState('')
  const [deal, setDeal] = useState<Deal | null>(null)
  const [sheet, setSheet] = useState<SheetFilters>(EMPTY_SHEET)
  const [sort, setSort] = useState<SearchSort>('newest')
  const [filterVisible, setFilterVisible] = useState(false)
  const [sortVisible, setSortVisible] = useState(false)
  const [viewMode, setViewMode] = useHomeView('grid')
  // Big photo cards or compact rows; the toggle sits next to the first "See all".
  const [layout, setLayout] = useCardLayout()
  const [topAgents, setTopAgents] = useState<any[]>([])
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!showAgents) return
    let active = true
    getTopVerifiedAgents(8).then((a) => active && setTopAgents(a)).catch(() => active && setTopAgents([]))
    return () => { active = false }
    // Fetch once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAgents])

  // Search as you type, after a short pause. Enter runs the same search at
  // once; running it twice for the same words is a no-op.
  useEffect(() => {
    const q = where.trim()
    if (q === (searchTerm || '')) return
    const id = window.setTimeout(() => (q ? search(q) : clearSearch()), 400)
    return () => window.clearTimeout(id)
  }, [where, searchTerm, search, clearSearch])

  const toTop = () => window.scrollTo({ top: 0 })

  const applySearch = useCallback((next: SheetFilters, nextSort: SearchSort = sort) => {
    setSheet(next)
    replaceFilters(toSearchFilters(next, nextSort))
  }, [replaceFilters, sort])

  const openTown = useCallback((town: string) => {
    setWhere(town)
    search(town)
    toTop()
  }, [search])

  // The tabs and the sheet's Rent | Buy | Land are the same choice.
  const changeDeal = (next: Deal | null) => {
    setDeal(next)
    const mode = dealToMode(next)
    applySearch(mode === sheet.mode ? sheet : { ...sheet, mode, propertyType: [], minPrice: null, maxPrice: null })
    // A new category starts at its first listing, not where the last one was scrolled to.
    toTop()
  }

  const clearEverything = () => {
    setWhere('')
    setDeal(null)
    setSort('newest')
    setSheet(EMPTY_SHEET)
    clearSearch()
    toTop()
  }

  useFeedSignal(viewMode === 'feed')

  const filterCount = activeFilterCount(sheet)
  const searching = !!searchTerm || filterCount > 0

  const byDeal = useCallback((list: PropertyData[]) => {
    if (deal === 'rent') return list.filter((p) => p.type === 'rent')
    if (deal === 'sale') return list.filter((p) => p.type === 'sale' && !isLand(p))
    if (deal === 'land') return list.filter(isLand)
    return list
  }, [deal])
  const all = useMemo(() => {
    const seen = new Set<string>()
    return [...featuredProperties, ...recentProperties].filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
  }, [featuredProperties, recentProperties])
  const featured = useMemo(() => byDeal(featuredProperties), [byDeal, featuredProperties])

  // Rails by town, busiest first. A listing already in Featured is not shown
  // again in its town rail, so the page does not look thinner than it is;
  // "See all" still counts every listing in the town.
  const townRails = useMemo(() => {
    const featuredIds = new Set(featured.map((p) => p.id))
    const byTown = new Map<string, PropertyData[]>()
    const other: PropertyData[] = []
    for (const p of byDeal(all)) {
      const name = resolveTown(p.town, p.location)
      if (!name) { other.push(p); continue }
      byTown.set(name, [...(byTown.get(name) || []), p])
    }
    const list: { town: string | null; items: PropertyData[]; total: number }[] = [...byTown.entries()]
      .sort((a, b) => b[1].length - a[1].length)
      .map(([name, items]) => ({ town: name, items: items.filter((p) => !featuredIds.has(p.id)), total: items.length }))
    const rest = other.filter((p) => !featuredIds.has(p.id))
    if (rest.length) list.push({ town: null, items: rest, total: rest.length })
    return list.filter((rail) => rail.items.length > 0)
  }, [all, byDeal, featured])

  // More results load when the end of the list scrolls into view.
  useEffect(() => {
    const el = moreRef.current
    if (!el || !searching || !hasMore) return
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) loadMore() }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [searching, hasMore, loadMore, results.length])

  const feedList = searching ? results : byDeal(all)
  if (viewMode === 'feed') {
    return (
      <div className="browse-feed">
        <PropertyFeedView
          properties={feedList}
          loading={searching ? searchLoading : homeLoading}
          onSwitchToGrid={() => setViewMode('grid')}
          header={isDesktop ? undefined : <MarketSwitch overlay />}
        />
      </div>
    )
  }

  const townTitle = (town: string | null, i: number) => {
    if (!town) return t('browse.moreHomes')
    const key = i % 3 === 0 ? 'homesIn' : i % 3 === 1 ? 'popularIn' : 'exploreIn'
    return t(`browse.${key}`, { town })
  }
  const layoutToggle = (
    <LayoutToggle value={layout} onChange={setLayout} labels={{ card: t('listing.showCards'), list: t('listing.showList') }} />
  )
  const tabs: BrowseTab<Deal>[] = [
    { key: null, label: t('browse.all'), Icon: LayoutGrid },
    { key: 'rent', label: t('browse.forRent'), Icon: Key },
    { key: 'sale', label: t('browse.forSale'), Icon: Tag },
    { key: 'land', label: t('searchSheet.modes.land'), Icon: LandPlot },
  ]
  const requestPath = basePath === '/user' ? '/user/deals' : '/guest/auth'

  // Active filters as removable chips under the results title.
  const priceChip = sheet.minPrice || sheet.maxPrice
    ? sheet.minPrice && sheet.maxPrice
      ? t('searchSheet.range', { min: shortMoney(sheet.minPrice), max: shortMoney(sheet.maxPrice) })
      : sheet.maxPrice ? `< ${shortMoney(sheet.maxPrice)}` : `${shortMoney(sheet.minPrice!)}+`
    : null
  const activeChips: { key: string; label: string; remove: () => void }[] = [
    ...sheet.propertyType.map((v) => ({ key: `t-${v}`, label: t(`listing.types.${v}`), remove: () => applySearch({ ...sheet, propertyType: sheet.propertyType.filter((x) => x !== v) }) })),
    ...sheet.category.map((v) => ({ key: `c-${v}`, label: t(`listing.standing.${v}`), remove: () => applySearch({ ...sheet, category: sheet.category.filter((x) => x !== v) }) })),
    ...(priceChip ? [{ key: 'price', label: `${priceChip} FCFA`, remove: () => applySearch({ ...sheet, minPrice: null, maxPrice: null }) }] : []),
    ...(sheet.bedrooms ? [{ key: 'beds', label: t('browse.bedsMin', { count: sheet.bedrooms }), remove: () => applySearch({ ...sheet, bedrooms: null }) }] : []),
    ...(sheet.verifiedOnly ? [{ key: 'verified', label: t('searchSheet.verifiedChip'), remove: () => applySearch({ ...sheet, verifiedOnly: false }) }] : []),
  ]
  const chipRow = activeChips.length > 0 && (
    <div className="ph-active hidden-scrollbar">
      {activeChips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.remove}
          className="ph-active-chip"
          aria-label={t('searchSheet.removeFilter', { label: c.label })}
        >
          {c.label}
          <X size={14} aria-hidden="true" />
        </button>
      ))}
    </div>
  )

  const openMap = () => navigate(searchTerm ? `${basePath}/map?focusQuery=${encodeURIComponent(searchTerm)}` : `${basePath}/map`)

  const loading = searching ? searchLoading : homeLoading
  const error = searching ? searchError : homeError
  const nothing = !loading && !error && (searching ? results.length === 0 : all.length === 0)

  let body: React.ReactNode
  if (loading && (searching ? results.length === 0 : all.length === 0)) {
    // Shaped like what is loading: rails on Home, the results grid when searching.
    body = searching ? (
      <div>
        <div className="ph-results-head"><Skeleton width="40%" height={24} /></div>
        <PropertyCardSkeleton
          count={layout === 'list' ? 5 : 6}
          shape={layout === 'list' ? 'row' : 'card'}
          gridClassName={layout === 'list' ? 'ph-list' : 'property-grid'}
        />
      </div>
    ) : (
      <div>
        <RailSkeleton layout={layout} />
        <RailSkeleton layout={layout} />
      </div>
    )
  } else if (error && (searching ? results.length === 0 : all.length === 0)) {
    body = (
      <div className="ph-empty" role="alert">
        <p className="ph-empty-title">{t('home.failedToLoadProperties')}</p>
        <p>{String(error)}</p>
      </div>
    )
  } else if (nothing && searching) {
    // Names the search, shows what narrowed it, and offers ways forward.
    const others = POPULAR_TOWNS.filter((town) => town.toLowerCase() !== searchTerm.toLowerCase()).slice(0, 4)
    body = (
      <div className="ph-empty">
        <span className="ph-empty-icon" aria-hidden="true"><SearchX size={28} /></span>
        <p className="ph-empty-title">
          {searchTerm ? t('searchSheet.noneFor', { term: searchTerm }) : t('searchSheet.noneTitle')}
        </p>
        <p>{activeChips.length > 0 ? t('searchSheet.noneBodyFilters') : t('searchSheet.noneBody')}</p>
        {chipRow}
        <button type="button" className="ph-btn ph-btn--primary" onClick={clearEverything}>{t('searchSheet.clearSearch')}</button>
        {others.length > 0 && (
          <>
            <p style={{ marginTop: 16 }}>{t('searchSheet.tryTown')}</p>
            <div className="ph-towns">
              {others.map((town) => (
                <button key={town} type="button" className="ph-town" onClick={() => openTown(town)}>
                  {t('browse.homesIn', { town })}
                </button>
              ))}
            </div>
          </>
        )}
        <button type="button" className="ph-btn ph-btn--secondary" style={{ marginTop: 16 }} onClick={() => navigate(requestPath)}>
          {t('deals.requestProperty')}
        </button>
        <p className="ph-empty-note">{t('browse.requestText')}</p>
      </div>
    )
  } else if (nothing) {
    body = (
      <div className="ph-empty">
        <p className="ph-empty-title">{t('home.noPropertiesAvailable')}</p>
        <p>{t('browse.requestText')}</p>
        <button type="button" className="ph-btn ph-btn--primary" onClick={() => navigate(requestPath)}>{t('deals.requestProperty')}</button>
      </div>
    )
  } else if (searching) {
    const count = totalCount || results.length
    body = (
      <section aria-labelledby="ph-results-title">
        <div className="ph-results-head">
          <h2 id="ph-results-title">
            {searchTerm
              ? count === 1 ? t('searchSheet.homesInOne', { place: searchTerm }) : t('searchSheet.homesInMany', { n: count, place: searchTerm })
              : count === 1 ? t('searchSheet.homesOne') : t('searchSheet.homesMany', { n: count })}
          </h2>
          {layoutToggle}
        </div>
        {/* Sort, Filters and Map, right above the list. */}
        <div className="ph-controls hidden-scrollbar">
          <button type="button" className="ph-control" onClick={() => setSortVisible(true)}>
            <ArrowUpDown size={16} aria-hidden="true" />
            {t('searchSheet.sortLabel', { value: t(`searchSheet.sortShort.${sort}`) })}
          </button>
          <button type="button" className={`ph-control${filterCount > 0 ? ' is-on' : ''}`} onClick={() => setFilterVisible(true)}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            {filterCount > 0 ? t('searchSheet.filtersCount', { count: filterCount }) : t('searchSheet.title')}
          </button>
          <button type="button" className="ph-control" onClick={openMap}>
            <MapIcon size={16} aria-hidden="true" />
            {t('searchSheet.map')}
          </button>
        </div>
        {chipRow}
        <div className={layout === 'list' ? 'ph-list' : 'property-grid'}>
          {results.map((p) => <PropertyCard key={p.id} property={p} variant={layout} source="search" />)}
        </div>
        {hasMore && (
          <div ref={moreRef} className="ph-more" role="status">
            {searchLoading ? t('common.loading') : (
              <button type="button" className="ph-btn ph-btn--secondary" onClick={loadMore}>{t('search.loadMore', 'Load more')}</button>
            )}
          </div>
        )}
      </section>
    )
  } else {
    body = (
      <>
        {featured.length > 0 && (
          <Rail
            title={t('browse.featured')}
            onOpen={() => navigate(`${basePath}/explore?filter=featured`)}
            seeAllLabel={t('listing.seeAll')}
            count={featured.length}
            layout={layout}
            toggle={layoutToggle}
            prevLabel={t('browse.prev')}
            nextLabel={t('browse.next')}
          >
            {featured.map((p) => <RailItem key={p.id}><PropertyCard property={p} source="featured" variant={layout} /></RailItem>)}
          </Rail>
        )}

        {townRails.map((rail, i) => (
          <Rail
            key={rail.town || 'more'}
            title={townTitle(rail.town, i)}
            onOpen={rail.town ? () => openTown(rail.town as string) : undefined}
            seeAllLabel={t('listing.seeAll')}
            count={rail.total}
            layout={layout}
            // Without "See all" a list would hide what does not fit, so show every row.
            listLimit={rail.town ? 4 : rail.items.length}
            toggle={featured.length === 0 && i === 0 ? layoutToggle : undefined}
            prevLabel={t('browse.prev')}
            nextLabel={t('browse.next')}
          >
            {rail.items.map((p) => <RailItem key={p.id}><PropertyCard property={p} variant={layout} /></RailItem>)}
          </Rail>
        ))}

        {showAgents && topAgents.length > 0 && (
          <Rail title={t('browse.topAgents')} onOpen={() => navigate(`${basePath}/explore?filter=agents`)} prevLabel={t('browse.prev')} nextLabel={t('browse.next')}>
            {topAgents.map((agent) => {
              const rating = agent.verification?.average_rating || 0
              return (
                <button key={agent.id} type="button" className="properties-home-agent" onClick={() => navigate(`/agents/${agent.id}`)}>
                  {agent.avatar_url ? <img src={agent.avatar_url} alt="" /> : <span className="properties-home-agent-avatar"><UserIcon size={24} /></span>}
                  <strong>{agent.full_name}</strong>
                  <span><Star size={12} aria-hidden="true" /> {rating ? rating.toFixed(1) : '–'}</span>
                </button>
              )
            })}
          </Rail>
        )}

        {/* A one-night hotel offer makes no sense next to houses for sale or land:
            those lists end with a way to ask for what is missing. */}
        {deal === null || deal === 'rent' ? (
          <StaysDoorway />
        ) : (
          <button type="button" className="ph-request" onClick={() => navigate(requestPath)}>
            <span className="ph-request-icon" aria-hidden="true"><SearchX size={22} /></span>
            <span className="ph-request-text">
              <strong>{t('browse.cantFindIt')}</strong>
              <span>{t('browse.requestText')}</span>
            </span>
            <span className="ph-request-link">{t('deals.requestProperty')}</span>
          </button>
        )}
      </>
    )
  }

  return (
    <div className="home-container browse-page properties-home">
      <div className="browse-top">
        <BrowseHead onFeed={feedList.length > 0 ? () => setViewMode('feed') : undefined} feedLabel={t('feedView.videoTours')}>
          <MarketSwitch tabs />
        </BrowseHead>
        <SearchPill
          picks={POPULAR_TOWNS.map((town) => ({ label: town, onPick: () => openTown(town) }))}
          picksLabel={t('browse.where')}
          onExplore={() => navigate(`${basePath}/explore`)}
          exploreLabel={t('browse.explore')}
          whereLabel={t('browse.where')}
          value={where}
          onChange={setWhere}
          onClear={() => { setWhere(''); clearSearch(); setSheet(EMPTY_SHEET); setDeal(null) }}
          placeholder={t('browse.placeholder')}
          segments={[]}
          onSubmit={() => (where.trim() ? search(where.trim()) : clearSearch())}
          submitLabel={t('browse.search')}
          clearLabel={t('searchSheet.clearSearch')}
          moreLabel={t('searchSheet.title')}
          onFilters={() => setFilterVisible(true)}
          filterCount={filterCount}
        />
        <BrowseTabs<Deal> tabs={tabs} value={deal} onChange={changeDeal} label={t('browse.all')} />
      </div>

      {body}

      <FloatingActions
        actions={[
          { key: 'explore', label: t('browse.explore'), Icon: Compass, onClick: () => setViewMode('feed') },
          { key: 'map', label: t('browse.map'), Icon: MapIcon, onClick: openMap },
        ]}
      />

      <FilterSheet
        visible={filterVisible}
        term={searchTerm}
        initial={sheet}
        onClose={() => setFilterVisible(false)}
        onApply={(next) => {
          setDeal(modeToDeal(next.mode))
          applySearch(next)
          toTop()
        }}
      />
      <SortSheet
        visible={sortVisible}
        value={sort}
        onClose={() => setSortVisible(false)}
        onChange={(next) => { setSort(next); applySearch(sheet, next) }}
      />
    </div>
  )
}
