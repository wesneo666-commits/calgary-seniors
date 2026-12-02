import { useListings } from './store.js'

export default function ListingPlaceholder({ id }) {
  const listing = useListings().find((item) => item.id === id)

  return (
    <section className="admin-panel">
      <a href="#/listings" className="admin-back-link">← Back to listings</a>
      <h1 id="admin-page-title" tabIndex="-1">{listing ? listing.programName : 'Listing not found'}</h1>
      {listing && <p className="admin-muted">{listing.organization}</p>}
      <p>The edit form for this listing is planned for phase 2.</p>
    </section>
  )
}
