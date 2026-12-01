import { useState, useMemo, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import programs from './data/programs.json'
import SearchBar from './components/SearchBar.jsx'
import LineIcon from './components/LineIcon.jsx'
import SiteMenu from './components/SiteMenu.jsx'
import FilterPanel from './components/FilterPanel.jsx'
import ResultsList from './components/ResultsList.jsx'
import ProgramDetail from './components/ProgramDetail.jsx'
import HelpModal from './components/HelpModal.jsx'
import AboutPage from './components/AboutPage.jsx'
import SubmissionModal from './components/SubmissionModal.jsx'
import AccessibilityPanel from './components/AccessibilityPanel.jsx'
import WizardLanding from './components/WizardLanding.jsx'
import GuidedTour from './components/GuidedTour.jsx'
import { filterPrograms, sortResults } from './utils/search.js'
import Footer from './components/Footer.jsx'
import { useAccessibility } from './hooks/useAccessibility.js'

const EMPTY_FILTERS = {
  query: '',
  quadrant: [],
  // Every filter takes several choices (V5, 2026-11-13: service type and
  // cost joined location and format).
  serviceArea: [],
  cost: [],
  // Several formats can be chosen at once, like Location (V5, 2026-11-10).
  format: [],
  // Draft target population filter, directory only (2026-12-01).
  population: [],
}

export function isFilterActive(value) {
  return Array.isArray(value) ? value.length > 0 : value !== ''
}

export const PAGE_SIZE_OPTIONS = [10, 20, 30, 50]
const DEFAULT_PAGE_SIZE = 20

// Phase 1 tests focus on search, filters, and display settings. Keep the
// product landing page code available for Phase 2, but start test participants
// directly in the searchable directory without a competing mode switch.
const PHASE_ONE_TEST_MODE = true

// Same focus-trap pattern used by HelpModal/AboutModal/ProgramDetail — kept
// here too rather than pulled into a shared util, consistent with how those
// components each define their own copy.
const FOCUSABLE = 'a[href], button:not([disabled]), input, select, [tabindex]:not([tabindex="-1"])'

function getSharedProgramId() {
  return new URLSearchParams(window.location.search).get('program')
}

// ?view=about shows the About page (V5 A-01).
function getView() {
  return new URLSearchParams(window.location.search).get('view') === 'about' ? 'about' : 'directory'
}

// Landing A/B layout (V5 L-04): ?layout=b puts filters above search.
function getLandingLayout() {
  return new URLSearchParams(window.location.search).get('layout') === 'b' ? 'b' : 'a'
}

// Guided tour (2026-10-20 review, B-04). It no longer pops up on a first
// visit (V5 round 6, 2026-11-13): it starts from "Take the guided tour" in
// How to use this. ?tour still opens it on load, for reviewers and testing
// sessions.
const TOUR_SEEN_KEY = 'csrg-tour-seen'
function shouldStartTour() {
  return new URLSearchParams(window.location.search).has('tour')
}

function GearIcon() {
  // Long-toothed gear so it reads unmistakably as settings (V5 DS-03). Eight
  // evenly spaced teeth around the centre; the old hand-drawn path was
  // shorter at the bottom, so it looked cut off (2026-10-20 review, Q-04).
  return (
    <svg className="a11y-gear-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M9.75 4.64L10.37 1.73L13.63 1.73L14.25 4.64L15.61 5.2L18.11 3.59L20.41 5.89L18.8 8.39L19.36 9.75L22.27 10.37L22.27 13.63L19.36 14.25L18.8 15.61L20.41 18.11L18.11 20.41L15.61 18.8L14.25 19.36L13.63 22.27L10.37 22.27L9.75 19.36L8.39 18.8L5.89 20.41L3.59 18.11L5.2 15.61L4.64 14.25L1.73 13.63L1.73 10.37L4.64 9.75L5.2 8.39L3.59 5.89L5.89 3.59L8.39 5.2Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

// Round two opens on the landing page (Kate, 2026-11-05; tracker B-01).
// PHASE_ONE_TEST_MODE still hides the Direct Search / Directory header toggle.
// ?view=landing remains a stable link to it.
const LANDING_IS_HOME = true
function isLandingPreview() {
  return new URLSearchParams(window.location.search).get('view') === 'landing'
}
function startsOnLanding() {
  return LANDING_IS_HOME || isLandingPreview() || !PHASE_ONE_TEST_MODE
}

// Escape-to-close plus the same Tab focus-trap used by the other overlays in
// this app (HelpModal/AboutModal/ProgramDetail) — without it, a keyboard user
// tabbing through (especially the filter drawer's many checkbox buttons) can
// tab straight out into the page underneath.
function useOverlayKeys(open, onClose, panelRef) {
  useEffect(() => {
    if (!open) return
    function handleKey(e) {
      if (e.key === 'Escape') { onClose(); return }
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = [...panelRef.current.querySelectorAll(FOCUSABLE)]
        if (focusable.length === 0) return
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey) {
          if (document.activeElement === first) { e.preventDefault(); last.focus() }
        } else {
          if (document.activeElement === last) { e.preventDefault(); first.focus() }
        }
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose, panelRef])

  useEffect(() => {
    if (open) panelRef.current?.querySelector(FOCUSABLE)?.focus()
  }, [open, panelRef])
}

export default function App() {
  const { prefs, set, reset: resetA11y } = useAccessibility()
  const [showA11y, setShowA11y] = useState(false)
  const [showMobileFilters, setShowMobileFilters] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [view, setView] = useState(getView)
  const [showSubmission, setShowSubmission] = useState(false)
  const [showTour, setShowTour] = useState(shouldStartTour)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [selectedProgram, setSelectedProgram] = useState(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)
  // Alphabetical by organization by default (V5 D-01).
  const [sort, setSort] = useState('org-az')
  const [landingMode, setLandingMode] = useState(
    startsOnLanding() ? 'wizard' : 'direct'
  )
  const [sharedProgramId, setSharedProgramId] = useState(getSharedProgramId)
  const filterDrawerRef = useRef(null)
  const submissionTriggerRef = useRef(null)

  const closeSubmission = useCallback(() => {
    setShowSubmission(false)
    window.requestAnimationFrame(() => submissionTriggerRef.current?.focus())
  }, [])

  // A copied/shared program link (?program=<id>) loads straight into a
  // single-card view instead of the full app backdrop — REQ-042.
  const sharedProgram = sharedProgramId ? programs.find((p) => p.id === sharedProgramId) : null

  // Opening a card puts its own link in the address bar (V5 SP-04), so
  // copying the URL shares that service; Back closes the card.
  const openProgram = useCallback((program) => {
    window.history.pushState({ program: program.id }, '', `?program=${encodeURIComponent(program.id)}`)
    setSelectedProgram(program)
  }, [])

  const closeProgram = useCallback(() => {
    if (window.history.state?.program) window.history.back()
    else setSelectedProgram(null)
  }, [])

  const openAbout = useCallback((e) => {
    e?.preventDefault()
    window.history.pushState({ view: 'about' }, '', '?view=about')
    setView('about')
  }, [])

  const closeAbout = useCallback(() => {
    if (window.history.state?.view === 'about') window.history.back()
    else {
      window.history.replaceState({}, '', window.location.pathname)
      setView('directory')
    }
  }, [])

  // Browser Back/Forward: keep the open card and the About page in step
  // with the address bar.
  useEffect(() => {
    function handlePop() {
      const id = getSharedProgramId()
      setSelectedProgram(id ? programs.find((p) => p.id === id) ?? null : null)
      setView(getView())
      setShowHelp(window.history.state?.help === true)
    }
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [])

  const exitSharedView = useCallback(() => {
    window.history.pushState({}, '', window.location.pathname)
    setSharedProgramId(null)
  }, [])

  const setFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
  }, [])

  const removeFilter = useCallback((key, value) => {
    setFilters((prev) => {
      if (Array.isArray(prev[key])) {
        return { ...prev, [key]: prev[key].filter((v) => v !== value) }
      }
      return { ...prev, [key]: '' }
    })
  }, [])

  // Stable identities so useOverlayKeys' effect isn't torn down and rebuilt
  // on every render (an inline arrow here would change every time).
  const closeMobileFilters = useCallback(() => setShowMobileFilters(false), [])
  // On a phone, How to use this is a page of its own (V5 round 6), so it
  // gets a history entry: the phone's Back button returns to the directory.
  const openHelp = useCallback(() => {
    const phone = window.matchMedia?.('(max-width: 640px)').matches
    if (phone && window.history.state?.help !== true) {
      window.history.pushState({ ...(window.history.state || {}), help: true }, '', window.location.href)
    }
    setShowHelp(true)
  }, [])
  const closeHelp = useCallback(() => {
    // Going back fires popstate, which closes it.
    if (window.history.state?.help === true) window.history.back()
    else setShowHelp(false)
  }, [])

  const closeTour = useCallback(() => {
    try { localStorage.setItem(TOUR_SEEN_KEY, '1') } catch { /* private mode */ }
    setShowTour(false)
  }, [])

  // The tour walks through the home page, so starting it from the About page
  // or an open service first goes home; otherwise the tour switched on but
  // stayed hidden, then popped up later on leaving that page (2026-11-27).
  // A fresh history entry keeps the phone's Back button returning to the
  // page the tour was started from.
  const startTour = useCallback(() => {
    setShowA11y(false)
    if (view !== 'directory' || selectedProgram || sharedProgramId) {
      window.history.pushState({}, '', window.location.pathname)
      setShowHelp(false)
      setSelectedProgram(null)
      setSharedProgramId(null)
      setView('directory')
    } else {
      closeHelp()
    }
    window.scrollTo(0, 0)
    setShowTour(true)
  }, [view, selectedProgram, sharedProgramId, closeHelp])

  const clearFilters = useCallback(() => {
    setFilters((prev) => ({ ...EMPTY_FILTERS, query: prev.query }))
  }, [])

  const resetHome = useCallback(() => {
    setFilters(EMPTY_FILTERS)
    setSort('org-az')
    setLandingMode(startsOnLanding() ? 'wizard' : 'direct')
    if (view === 'about') closeAbout()
    if (showHelp) closeHelp()
    setShowA11y(false)
    window.scrollTo(0, 0)
  }, [view, closeAbout, showHelp, closeHelp])

  // Bring the results into view after a search or filter is applied, so the
  // change is visible — especially on phones (V5 S-05/F-09).
  const scrollToResults = useCallback(() => {
    window.requestAnimationFrame(() => {
      document.getElementById('results-top')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  const submitSearch = useCallback((q) => {
    setFilters((prev) => ({ ...prev, query: q }))
    setLandingMode('direct')
    if (q) scrollToResults()
  }, [scrollToResults])

  // Landing → directory always opens at the top of the page, not wherever
  // the landing page was scrolled to (V5 round 3).
  // The jump happens in a layout effect once the directory has rendered.
  const scrollTopAfterLanding = useRef(false)
  const leaveLanding = useCallback(() => {
    scrollTopAfterLanding.current = true
    setLandingMode('direct')
  }, [])

  const applyLandingFilters = useCallback((selection) => {
    setFilters({ ...EMPTY_FILTERS, ...selection })
    leaveLanding()
  }, [leaveLanding])

  const countLandingMatches = useCallback(
    (selection) => filterPrograms(programs, { ...EMPTY_FILTERS, ...selection }).length,
    [],
  )

  const allResults = useMemo(() => {
    const filtered = filterPrograms(programs, filters)
    const base = sortResults(filtered, filters.query)
    if (sort === 'name-az') return [...base].sort((a, b) => a.programName.localeCompare(b.programName))
    if (sort === 'org-az')  return [...base].sort((a, b) =>
      a.organization.localeCompare(b.organization) || a.programName.localeCompare(b.programName))
    return base
  }, [filters, sort])

  // Reset to page 1 whenever filters or page size change
  useEffect(() => {
    setPage(1)
  }, [filters, pageSize])

  // Auto-switch sort: relevance when searching, organization A-Z when browsing
  useEffect(() => {
    if (filters.query && sort === 'org-az') setSort('relevance')
    else if (!filters.query && sort === 'relevance') setSort('org-az')
  }, [filters.query])

  useOverlayKeys(showMobileFilters, closeMobileFilters, filterDrawerRef)

  const totalPages = Math.ceil(allResults.length / pageSize)
  const pageResults = allResults.slice((page - 1) * pageSize, page * pageSize)

  const hasActiveFilters = Object.values(filters).some(isFilterActive)
  // Filters only — the search term has its own Clear in the results header.
  const activeFilterCount = Object.entries(filters)
    .filter(([key, value]) => key !== 'query' && isFilterActive(value)).length
  const showWizard = startsOnLanding() && landingMode === 'wizard' && !hasActiveFilters
  // Home is the landing page; the Home button shows as current there.
  const isHome = view === 'directory' && showWizard

  useLayoutEffect(() => {
    if (!showWizard && scrollTopAfterLanding.current) {
      scrollTopAfterLanding.current = false
      window.scrollTo({ top: 0, behavior: 'instant' })
    }
  }, [showWizard])

  if (sharedProgram) {
    return (
      <ProgramDetail
        program={sharedProgram}
        onClose={exitSharedView}
        backLabel="← Back to EngAGE"
      />
    )
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* On the landing page the header opens up into the mockup's hero: the
          large rings-left lockup over the skyline, no white bar or strip. */}
      <header className={`site-header${view === 'directory' && showWizard ? ' site-header--landing' : ''}`} role="banner">
        <div className="container">
          <div className="site-header-inner">
            {/* The logo leads home, and so does the labelled Home button:
                testers didn't know the logo did (V5 2026-11-10; logo kept
                clickable in round 6). */}
            <button
              type="button"
              className="site-logo-wrap site-logo-btn"
              onClick={resetHome}
              aria-label="EngAGE home"
            >
              {/* Official EngAGE lockups from the Calgary Seniors asset package:
                  rings-left "Large" on the landing hero, rings-right "Regular"
                  on inner pages, and the stacked "Vertical" cut on phones. The
                  artwork carries the tagline, so it is not repeated as text. */}
              <picture className="site-logo-picture">
                <source media="(max-width: 640px)" srcSet={`${import.meta.env.BASE_URL}engage-logo-stacked.svg`} />
                <img
                  src={`${import.meta.env.BASE_URL}${view === 'directory' && showWizard ? 'engage-logo-large.svg' : 'engage-logo.svg'}`}
                  alt=""
                  className="site-logo"
                />
              </picture>
            </button>
            <div className="site-header-text">
              <h1 className="sr-only">EngAGE: Calgary Directory for Aging Well</h1>
            </div>
            {!PHASE_ONE_TEST_MODE && (
              <div className="landing-mode-toggle" role="group" aria-label="Choose how to find a program">
                <button
                  type="button"
                  className={`landing-mode-btn${landingMode === 'direct' ? ' landing-mode-btn--active' : ''}`}
                  onClick={() => setLandingMode('direct')}
                  aria-pressed={landingMode === 'direct'}
                >
                  Direct Search
                </button>
                <button
                  type="button"
                  className={`landing-mode-btn${landingMode === 'wizard' ? ' landing-mode-btn--active' : ''}`}
                  onClick={() => setLandingMode('wizard')}
                  aria-pressed={landingMode === 'wizard'}
                >
                  Directory
                </button>
              </div>
            )}
            {/* On a computer: Home, About, How to use this, Text & Display as
                buttons. On a phone: a row above the logo with Home on the left
                and ☰ Menu (the other three) on the right (V5 round 6). */}
            <div className="site-header-actions">
              <button
                type="button"
                className="home-btn"
                onClick={resetHome}
                aria-current={isHome ? 'page' : undefined}
              >
                <LineIcon name="home" size={18} /> Home
              </button>
              {/* Visible About link alongside the other header controls; the
                  footer one was easy to miss (2026-10-20 review, Q-05). */}
              <a
                href="?view=about"
                className="about-btn"
                onClick={openAbout}
                aria-current={view === 'about' ? 'page' : undefined}
              >
                {/* Non-breaking space: the button is a flex box, which drops
                    a plain space before the span. */}
                About<span className="about-btn-long">&nbsp;EngAGE</span>
              </a>
              <button
                className="help-btn"
                onClick={() => (showHelp ? closeHelp() : openHelp())}
                aria-expanded={showHelp}
                aria-label="How to use this directory"
              >
                How to use this
              </button>
              <div className="a11y-btn-wrap">
                <button
                  className="a11y-toggle-btn"
                  onClick={() => setShowA11y((v) => !v)}
                  aria-expanded={showA11y}
                  aria-label="Text and display settings"
                >
                  <GearIcon /> Text &amp; Display ▾
                </button>
                {showA11y && (
                  <>
                    <div className="a11y-backdrop" aria-hidden="true" onClick={() => setShowA11y(false)} />
                    <AccessibilityPanel
                      prefs={prefs}
                      set={set}
                      reset={resetA11y}
                      onClose={() => setShowA11y(false)}
                    />
                  </>
                )}
              </div>
              <SiteMenu
                onAbout={openAbout}
                onHelp={openHelp}
                onDisplay={() => setShowA11y(true)}
                aboutCurrent={view === 'about'}
              />
            </div>
          </div>
        </div>
      </header>

      {view === 'directory' && !showWizard && (
      <div className="search-section" role="search">
        <div className="container">
          <div className="search-row">
            <SearchBar
              value={filters.query}
              onSubmit={submitSearch}
            />
            {!showWizard && (
              <button
                type="button"
                className="mobile-filter-btn"
                onClick={() => setShowMobileFilters(true)}
                aria-haspopup="dialog"
                aria-expanded={showMobileFilters}
              >
                {/* On phones the full-width button says what filters are for,
                    since the panel is hidden behind it (2026-10-20 review, Q-07). */}
                <LineIcon name="filter" /> <span className="mobile-filter-label-long">Narrow your search with filters</span>
                <span className="mobile-filter-label-short">Filters</span>
                {activeFilterCount ? ` (${activeFilterCount})` : ''}
              </button>
            )}
          </div>
        </div>
      </div>
      )}

      <main id="main-content" className="container">
        {view === 'about' ? (
          <AboutPage onBack={closeAbout} />
        ) : showWizard ? (
          <WizardLanding
            layout={getLandingLayout()}
            onSearch={submitSearch}
            onApplyFilters={applyLandingFilters}
            countMatches={countLandingMatches}
            onBrowseAll={leaveLanding}
            onAbout={openAbout}
          />
        ) : (
          <div className="main-layout">
            {showMobileFilters && (
              <div className="mobile-filter-backdrop" aria-hidden="true" onClick={() => setShowMobileFilters(false)} />
            )}
            <aside
              aria-label="Filters"
              role={showMobileFilters ? 'dialog' : undefined}
              aria-modal={showMobileFilters ? 'true' : undefined}
              className={`filter-aside${showMobileFilters ? ' filter-aside--open' : ''}`}
              ref={filterDrawerRef}
            >
              <FilterPanel
                filters={filters}
                onFilterChange={setFilter}
                onClear={clearFilters}
                hasActive={activeFilterCount > 0}
                onCloseMobile={() => { setShowMobileFilters(false); scrollToResults() }}
                resultCount={allResults.length}
              />
            </aside>

            <section aria-label="Search results" id="results-top">
              <ResultsList
                results={pageResults}
                totalResults={allResults.length}
                totalCount={programs.length}
                filters={filters}
                onRemove={removeFilter}
                onSelect={openProgram}
                page={page}
                totalPages={totalPages}
                onPage={(p) => {
                  setPage(p)
                  document.getElementById('main-content')?.scrollIntoView({ behavior: 'smooth' })
                }}
                sort={sort}
                onSort={(s) => { setSort(s); setPage(1) }}
                pageSize={pageSize}
                onPageSize={setPageSize}
                onClearSearch={() => submitSearch('')}
              />
            </section>
          </div>
        )}
      </main>

      <Footer
        onAbout={openAbout}
        onSubmitProgram={() => setShowSubmission(true)}
        submissionTriggerRef={submissionTriggerRef}
      />

      {selectedProgram && (
        <ProgramDetail
          program={selectedProgram}
          onClose={closeProgram}
        />
      )}

      {showHelp && <HelpModal onClose={closeHelp} onStartTour={startTour} />}
      {/* The tour points at directory controls, so it waits until the
          directory is what's on screen. */}
      {showTour && view === 'directory' && !selectedProgram && (
        <GuidedTour onClose={closeTour} />
      )}
      {showSubmission && <SubmissionModal onClose={closeSubmission} />}

      {/* Chatbot removed for V5 (C-01); ChatWidget.jsx is kept so it can return. */}
    </>
  )
}
