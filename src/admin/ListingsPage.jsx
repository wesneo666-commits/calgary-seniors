import { useEffect, useMemo, useRef, useState } from 'react'
import { DETERMINANTS, GROUP_ICONS } from '../utils/constants.js'
import {
  STATUSES, clearJustAdded, lastEditedId, peekJustAdded, rememberListHash, resetDemoData, useLinkFlags, useListings,
} from './store.js'
import ConfirmDialog from './ConfirmDialog.jsx'

const PAGE_SIZE = 50

// Staff often start from a phone number or website someone mentioned, so
// search covers contact details too. Digits are compared without spaces or
// dashes, so "403 555 0100" finds "403-555-0100".
function searchText(listing) {
  return [
    listing.programName, listing.organization, listing.phone, listing.email, listing.fax,
    listing.orgWebsite, listing.programWebsite, listing.address, listing.keywords.join(' '),
  ].join(' ').toLowerCase()
}
const digitsOnly = (value) => value.replace(/\D/g, '')

function matchesSearch(listing, query) {
  if (!query) return true
  const text = searchText(listing)
  const digits = digitsOnly(text)
  return query.toLowerCase().split(/\s+/).every((word) => (
    text.includes(word) || (digitsOnly(word).length >= 3 && digits.includes(digitsOnly(word)))
  )) || (digitsOnly(query).length >= 7 && digits.includes(digitsOnly(query)))
}

// "April 2026" → a number that sorts by date. Blank sorts as oldest.
function monthValue(label) {
  const time = Date.parse(`1 ${label}`)
  return Number.isNaN(time) ? 0 : time
}

const SORTS = {
  name: { label: 'Service name, A to Z', compare: (a, b) => a.programName.localeCompare(b.programName) },
  oldest: { label: 'Least recently updated', compare: (a, b) => monthValue(a.lastUpdated) - monthValue(b.lastUpdated) || a.programName.localeCompare(b.programName) },
  newest: { label: 'Most recently updated', compare: (a, b) => monthValue(b.lastUpdated) - monthValue(a.lastUpdated) || a.programName.localeCompare(b.programName) },
}

export default function ListingsPage({ params }) {
  const listings = useListings()
  // Search, filters and page live in the address (#/listings?q=…&page=2), so
  // coming back from the editor returns to exactly the same view.
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const [serviceType, setServiceType] = useState(() => params.get('type') ?? '')
  const [status, setStatus] = useState(() => params.get('status') ?? '')
  const [sort, setSort] = useState(() => (SORTS[params.get('sort')] ? params.get('sort') : 'name'))
  const [page, setPage] = useState(() => Math.max(1, Number(params.get('page')) || 1))
  const [confirmReset, setConfirmReset] = useState(false)
  const [highlightId] = useState(lastEditedId)
  const linkFlags = useLinkFlags()
  const brokenIds = useMemo(
    () => new Set(linkFlags.filter((f) => f.status === 'open').map((f) => f.listingId)),
    [linkFlags]
  )
  const countRef = useRef(null)

  const filtered = useMemo(
    () => listings.filter((listing) =>
      matchesSearch(listing, query.trim()) &&
      (!serviceType || listing.determinant.includes(serviceType)) &&
      (!status || listing.status === status)
    ).sort(SORTS[sort].compare),
    [listings, query, serviceType, status, sort]
  )

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * PAGE_SIZE
  const rows = filtered.slice(start, start + PAGE_SIZE)
  const statusLabel = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]))
  const publishedCount = listings.filter((l) => l.status === 'published').length
  const hiddenCount = listings.length - publishedCount

  // Keep the address in step with the view without adding history entries.
  useEffect(() => {
    const next = new URLSearchParams()
    if (query) next.set('q', query)
    if (serviceType) next.set('type', serviceType)
    if (status) next.set('status', status)
    if (sort !== 'name') next.set('sort', sort)
    if (currentPage > 1) next.set('page', String(currentPage))
    const hash = `#/listings${next.size ? `?${next}` : ''}`
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash)
    rememberListHash(hash)
  }, [query, serviceType, status, sort, currentPage])

  // Back from the editor: bring the row just edited into view. A listing
  // just added may sort onto another page, so go to that page first.
  const [justAdded] = useState(peekJustAdded)
  const [jumped, setJumped] = useState(false)
  useEffect(() => {
    if (!justAdded || jumped) return
    setJumped(true)
    clearJustAdded()
    const index = filtered.findIndex((listing) => listing.id === justAdded)
    const targetPage = Math.floor(index / PAGE_SIZE) + 1
    if (index >= 0 && targetPage !== currentPage) setPage(targetPage)
  }, [justAdded, jumped, filtered, currentPage])
  useEffect(() => {
    if (highlightId) document.getElementById(`row-${highlightId}`)?.scrollIntoView({ block: 'center' })
  }, [highlightId, currentPage])

  // A filter change starts again at page 1.
  function filterSetter(setter) {
    return (event) => { setter(event.target.value); setPage(1) }
  }

  function goToPage(next) {
    setPage(next)
    countRef.current?.scrollIntoView({ block: 'start' })
    countRef.current?.focus({ preventScroll: true })
  }

  return (
    <section>
      <div className="admin-page-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">Listings</h1>
          <p className="admin-muted">
            {publishedCount} published{hiddenCount > 0 && ` · ${hiddenCount} hidden from the public`}
          </p>
        </div>
        <div className="admin-page-actions">
          <button type="button" className="submission-secondary-btn" onClick={() => setConfirmReset(true)}>Reset demo data</button>
          <a href="#/listings/new" className="submission-primary-btn admin-btn-link">Add listing</a>
        </div>
      </div>

      <div className="admin-filters" role="search">
        <div className="submission-field admin-filter-search">
          <label htmlFor="listing-search">Search</label>
          <input id="listing-search" type="search" value={query} onChange={filterSetter(setQuery)} placeholder="Name, phone, email, website…" />
        </div>
        <div className="submission-field">
          <label htmlFor="listing-type">Service group</label>
          <select id="listing-type" value={serviceType} onChange={filterSetter(setServiceType)}>
            <option value="">All service groups</option>
            {DETERMINANTS.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </div>
        <div className="submission-field">
          <label htmlFor="listing-status">Status</label>
          <select id="listing-status" value={status} onChange={filterSetter(setStatus)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
        <div className="submission-field">
          <label htmlFor="listing-sort">Sort by</label>
          <select id="listing-sort" value={sort} onChange={filterSetter(setSort)}>
            {Object.entries(SORTS).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      <p className="admin-result-count" role="status" ref={countRef} tabIndex="-1">
        {filtered.length === 0
          ? 'No listings match these filters.'
          : filtered.length === 1
            ? 'Showing 1 listing'
            : `Showing ${start + 1}–${start + rows.length} of ${filtered.length} listings`}
      </p>

      {rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Service groups</th>
                <th scope="col">Last updated</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((listing) => (
                <tr
                  key={listing.id}
                  id={`row-${listing.id}`}
                  className={listing.id === highlightId ? 'admin-row--recent' : undefined}
                >
                  <td>
                    <span className="admin-row-title">{listing.programName}</span>
                    {listing.id === highlightId && <span className="admin-recent-tag">Last edited</span>}
                    {brokenIds.has(listing.id) && <span className="admin-flag-tag">Link problem</span>}
                    <span className="admin-muted">{listing.organization}</span>
                  </td>
                  <td>
                    <div className="admin-badges">
                      {listing.determinant.map((type) => (
                        <span key={type} className={`badge badge-service badge-service--${GROUP_ICONS[type]?.slug ?? 'home'}`}>{type}</span>
                      ))}
                    </div>
                  </td>
                  <td className="admin-nowrap">{listing.lastUpdated || '—'}</td>
                  <td><span className={`admin-status admin-status--${listing.status}`}>{statusLabel[listing.status]}</span></td>
                  <td>
                    <a className="admin-edit-link" href={`#/listings/${encodeURIComponent(listing.id)}`}>
                      Edit<span className="sr-only"> {listing.programName}</span>
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pageCount > 1 && (
        <nav className="admin-pagination" aria-label="Listing pages">
          <button type="button" className="submission-secondary-btn" disabled={currentPage === 1} onClick={() => goToPage(currentPage - 1)}>Previous</button>
          <span>Page {currentPage} of {pageCount}</span>
          <button type="button" className="submission-secondary-btn" disabled={currentPage === pageCount} onClick={() => goToPage(currentPage + 1)}>Next</button>
        </nav>
      )}

      {confirmReset && (
        <ConfirmDialog
          title="Reset the demo data?"
          confirmLabel="Reset all listings"
          cancelLabel="Cancel"
          tone="danger"
          onConfirm={() => { resetDemoData(); setConfirmReset(false) }}
          onCancel={() => setConfirmReset(false)}
        >
          <p>Listings go back to the original directory data, and submissions and link checks go back to the samples. Changes made in this browser will be lost.</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
