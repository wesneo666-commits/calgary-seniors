import { useEffect, useMemo, useState } from 'react'
import { DETERMINANTS, GROUP_ICONS } from '../utils/constants.js'
import { STATUSES, resetDemoData, useListings } from './store.js'

const PAGE_SIZE = 25

function matchesSearch(listing, query) {
  if (!query) return true
  const text = `${listing.programName} ${listing.organization}`.toLowerCase()
  return query.toLowerCase().split(/\s+/).every((word) => text.includes(word))
}

export default function ListingsPage() {
  const listings = useListings()
  const [query, setQuery] = useState('')
  const [serviceType, setServiceType] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(
    () => listings.filter((listing) =>
      matchesSearch(listing, query.trim()) &&
      (!serviceType || listing.determinant.includes(serviceType)) &&
      (!status || listing.status === status)
    ),
    [listings, query, serviceType, status]
  )

  // Any filter change starts again at page 1.
  useEffect(() => { setPage(1) }, [query, serviceType, status])

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const start = (page - 1) * PAGE_SIZE
  const rows = filtered.slice(start, start + PAGE_SIZE)
  const statusLabel = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]))

  function handleReset() {
    if (window.confirm('Reset all listings to the original directory data? Any changes made in this browser will be lost.')) {
      resetDemoData()
    }
  }

  return (
    <section>
      <div className="admin-page-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">Listings</h1>
          <p className="admin-muted">{listings.length} services in the directory</p>
        </div>
        <button type="button" className="submission-secondary-btn" onClick={handleReset}>Reset demo data</button>
      </div>

      <div className="admin-filters" role="search">
        <div className="submission-field admin-filter-search">
          <label htmlFor="listing-search">Search by service or organization</label>
          <input id="listing-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="submission-field">
          <label htmlFor="listing-type">Service type</label>
          <select id="listing-type" value={serviceType} onChange={(event) => setServiceType(event.target.value)}>
            <option value="">All service types</option>
            {DETERMINANTS.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </div>
        <div className="submission-field">
          <label htmlFor="listing-status">Status</label>
          <select id="listing-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <p className="admin-result-count" role="status">
        {filtered.length === 0
          ? 'No listings match these filters.'
          : `Showing ${start + 1}–${start + rows.length} of ${filtered.length} listings`}
      </p>

      {rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Service types</th>
                <th scope="col">Last updated</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((listing) => (
                <tr key={listing.id}>
                  <td>
                    <span className="admin-row-title">{listing.programName}</span>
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
          <button type="button" className="submission-secondary-btn" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {pageCount}</span>
          <button type="button" className="submission-secondary-btn" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </section>
  )
}
