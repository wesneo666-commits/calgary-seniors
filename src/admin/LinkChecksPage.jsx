import { useEffect, useMemo, useRef, useState } from 'react'
import {
  STATUSES, addFlagNote, reopenFlag, resolveFlag, updateListing, useLinkFlags, useListings,
} from './store.js'
import { SAMPLE_LAST_RUN } from './sampleLinkChecks.js'
import {
  FIELD_LABELS, PROBLEMS, RESOLUTIONS, failureStreak, formatDate, streakText,
} from './linkChecks.js'
import ConfirmDialog from './ConfirmDialog.jsx'

const VIEWS = [
  { value: 'open', label: 'Needs review' },
  { value: 'resolved', label: 'Resolved' },
]
const LISTING_STATUS = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]))

const isUrl = (value) => /^https?:\/\//i.test(value)

// ─── Queue ──────────────────────────────────────────────────────

export function LinkChecksQueue({ params }) {
  const flags = useLinkFlags()
  const listings = useListings()
  const byId = useMemo(() => Object.fromEntries(listings.map((l) => [l.id, l])), [listings])
  const [view, setView] = useState(() => {
    const value = params.get('view')
    return value === null ? 'open' : (['open', 'resolved', ''].includes(value) ? value : 'open')
  })

  const counts = {
    open: flags.filter((f) => f.status === 'open').length,
    resolved: flags.filter((f) => f.status === 'resolved').length,
  }

  // Longest-broken first, so nothing sits at the bottom for weeks.
  const rows = flags
    .filter((f) => !view || f.status === view)
    .sort((a, b) => (
      a.status !== b.status
        ? (a.status === 'open' ? -1 : 1)
        : a.status === 'open'
          ? (failureStreak(a).since ?? '').localeCompare(failureStreak(b).since ?? '')
          : (b.resolvedAt ?? '').localeCompare(a.resolvedAt ?? '')
    ))

  useEffect(() => {
    const hash = view === 'open' ? '#/link-checks' : `#/link-checks?view=${view}`
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash)
  }, [view])

  const run = SAMPLE_LAST_RUN

  return (
    <section>
      <div className="admin-page-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">Link checks</h1>
          <p className="admin-muted">
            Websites and email addresses the nightly check couldn’t reach. Each one failed at least two nights in a row, so a short outage won’t show up here.
          </p>
        </div>
      </div>

      <p className="admin-prototype-note admin-submissions-note">
        <strong>Prototype:</strong> these are sample results. The links weren’t actually checked, and the nightly job isn’t built yet.
      </p>

      <div className="admin-run-summary" aria-label="Last check">
        <div>
          <span className="admin-run-label">Last check</span>
          <span>{formatDate(run.at, true)}</span>
        </div>
        <div>
          <span className="admin-run-label">Checked</span>
          <span>{run.listingsChecked} listings, {run.linksChecked} links</span>
        </div>
        <div>
          <span className="admin-run-label">Failed</span>
          <span>{run.failed} links</span>
        </div>
        <div>
          <span className="admin-run-label">New problems</span>
          <span>{run.newlyFlagged}</span>
        </div>
        <div>
          <span className="admin-run-label">Next check</span>
          <span>{formatDate(run.nextRun, true)}</span>
        </div>
        <p className="admin-run-help">
          Each night checks about 15% of listings, so every listing is checked about once a week. Phone numbers can’t be checked automatically.
        </p>
      </div>

      <div className="admin-filters admin-filters--compact">
        <div className="submission-field">
          <label htmlFor="link-view">Show</label>
          <select id="link-view" value={view} onChange={(event) => setView(event.target.value)}>
            {VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label} ({counts[v.value]})</option>)}
            <option value="">All ({flags.length})</option>
          </select>
        </div>
      </div>

      <p className="admin-result-count" role="status">
        {rows.length === 0
          ? (view === 'open' ? 'Nothing needs review. Every flagged link has been dealt with.' : 'Nothing here yet.')
          : `${rows.length} ${rows.length === 1 ? 'problem' : 'problems'}${view === 'open' ? ', longest broken first' : ''}`}
      </p>

      {rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Problem</th>
                <th scope="col">Failing</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((flag) => {
                const listing = byId[flag.listingId]
                const lastNote = flag.notes[flag.notes.length - 1]
                return (
                  <tr key={flag.id}>
                    <td>
                      <span className="admin-row-title">{listing?.programName ?? 'Listing removed'}</span>
                      <span className="admin-muted">{listing?.organization}</span>
                    </td>
                    <td>
                      <span className="admin-problem">{PROBLEMS[flag.problem]?.label}</span>
                      <span className="admin-muted admin-url">{FIELD_LABELS[flag.field]}: {flag.url}</span>
                      {flag.status === 'open' && lastNote && (
                        <span className="admin-muted admin-last-note">Note: {lastNote.text}</span>
                      )}
                    </td>
                    <td>{flag.status === 'open' ? streakText(flag) : `Resolved ${formatDate(flag.resolvedAt)}`}</td>
                    <td>
                      <span className={`admin-status admin-status--flag-${flag.status}`}>
                        {flag.status === 'open' ? 'Needs review' : RESOLUTIONS[flag.resolution]}
                      </span>
                    </td>
                    <td>
                      <a className="admin-edit-link" href={`#/link-checks/${encodeURIComponent(flag.id)}`}>
                        {flag.status === 'open' ? 'Review' : 'View'}<span className="sr-only"> {listing?.programName}</span>
                      </a>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

// ─── One problem ────────────────────────────────────────────────

export function LinkCheckDetail({ id }) {
  const flags = useLinkFlags()
  const listings = useListings()
  const flag = flags.find((f) => f.id === id)
  const listing = flag ? listings.find((l) => l.id === flag.listingId) : null
  const [noteText, setNoteText] = useState('')
  const [dialog, setDialog] = useState(null)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const bannerRef = useRef(null)

  useEffect(() => {
    if (listing) document.title = `${listing.programName} · Link check · EngAGE Admin`
  }, [listing])

  // Show the result at the top, where the outcome now appears.
  useEffect(() => {
    if (!message) return
    window.scrollTo({ top: 0 })
    bannerRef.current?.focus({ preventScroll: true })
  }, [message])

  if (!flag) {
    return (
      <section className="admin-panel">
        <a href="#/link-checks" className="admin-back-link">← Back to link checks</a>
        <h1 id="admin-page-title" tabIndex="-1">Link check not found</h1>
        <p>It may have been removed, or the link is wrong.</p>
      </section>
    )
  }

  const problem = PROBLEMS[flag.problem] ?? { label: flag.problem, meaning: '', advice: '' }
  const editHref = listing ? `#/listings/${encodeURIComponent(listing.id)}` : null
  const recent = [...flag.history].reverse().slice(0, 10)
  const otherLinks = listing
    ? ['orgWebsite', 'programWebsite'].filter((f) => f !== flag.field && listing[f] && listing[f] !== flag.url)
    : []

  function saveNote(event) {
    event.preventDefault()
    if (!noteText.trim()) return
    addFlagNote(flag.id, noteText)
    setNoteText('')
  }

  function markWorking() {
    resolveFlag(flag.id, 'working', noteText)
    setNoteText('')
    setMessage('Marked as working. The nightly check keeps an eye on it and will flag it again if it fails.')
  }

  function confirmClosed() {
    resolveFlag(flag.id, 'archived', reason)
    updateListing(listing.id, { status: 'archived' }, { note: `Archived after a link check: ${problem.label.toLowerCase()}.` })
    setDialog(null)
    setReason('')
    setMessage('Listing archived. It’s hidden from the public and can be published again later.')
  }

  function confirmKeep() {
    resolveFlag(flag.id, 'kept', reason)
    setDialog(null)
    setReason('')
    setMessage('Kept as is. This problem won’t show again unless the link changes or you reopen it.')
  }

  function reopen() {
    reopenFlag(flag.id)
    setMessage('Moved back to Needs review.')
  }

  return (
    <section className="admin-submission">
      <a href="#/link-checks" className="admin-back-link">← Back to link checks</a>
      <div className="admin-page-head admin-editor-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">{listing?.programName ?? 'Listing removed'}</h1>
          <p className="admin-editor-meta">
            <span className={`admin-status admin-status--flag-${flag.status}`}>
              {flag.status === 'open' ? 'Needs review' : 'Resolved'}
            </span>
            {listing && <span>{listing.organization}</span>}
            {listing && <span>Listing is {LISTING_STATUS[listing.status].toLowerCase()}</span>}
          </p>
        </div>
        {editHref && (
          <div className="admin-page-actions">
            <a href={editHref} className="submission-secondary-btn admin-btn-link">Edit listing</a>
          </div>
        )}
      </div>

      {message && (
        <div className="admin-banner admin-banner--neutral" role="status" tabIndex="-1" ref={bannerRef}>
          <p>{message}</p>
          <a href="#/link-checks">Back to link checks</a>
        </div>
      )}

      {flag.status === 'resolved' && (
        <div className={`admin-outcome ${flag.resolution === 'archived' ? 'admin-outcome--declined' : 'admin-outcome--added'}`}>
          <p>
            <strong>{RESOLUTIONS[flag.resolution]}</strong> on {formatDate(flag.resolvedAt)}
            {flag.resolvedBy && ` by ${flag.resolvedBy}`}.
          </p>
          <button type="button" className="submission-secondary-btn admin-btn-sm" onClick={reopen}>Move back to Needs review</button>
        </div>
      )}

      <div className="admin-submission-layout">
        <div className="admin-stack">
          <div className="admin-fieldset">
            <h2 className="admin-section-title">What the check found</h2>
            <p className="admin-problem-headline">{problem.label}</p>
            <dl className="admin-details">
              <Detail label={FIELD_LABELS[flag.field]} wide>
                {isUrl(flag.url)
                  ? <a href={flag.url} target="_blank" rel="noreferrer">{flag.url}<span className="sr-only"> (opens in a new tab)</span></a>
                  : flag.url}
              </Detail>
              {flag.redirectTo && <Detail label="Now goes to" wide>{flag.redirectTo}</Detail>}
              <Detail label="Failing">{streakText(flag)}</Detail>
              <Detail label="Last checked">{formatDate(failureStreak(flag).lastChecked, true)}</Detail>
            </dl>
            <p>{problem.meaning}</p>
          </div>

          {flag.status === 'open' && (
            <div className="admin-fieldset">
              <h2 className="admin-section-title">Before you change anything</h2>
              <p>{problem.advice}</p>
              {listing && (
                <dl className="admin-details">
                  <Detail label="Phone">{listing.phone}</Detail>
                  <Detail label="Email">{listing.email}</Detail>
                  {otherLinks.map((field) => (
                    <Detail key={field} label={FIELD_LABELS[field]} wide>
                      <a href={listing[field]} target="_blank" rel="noreferrer">
                        {listing[field]}<span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </Detail>
                  ))}
                </dl>
              )}
            </div>
          )}

          {flag.status === 'open' && listing && (
            <div className="admin-fieldset">
              <h2 className="admin-section-title">What did you find?</h2>
              <div className="admin-resolve-options">
                <div className="admin-resolve-option">
                  <button type="button" className="submission-secondary-btn" onClick={markWorking}>It’s working now</button>
                  <p className="admin-muted">It was a short outage. Closes this problem. The nightly check keeps watching.</p>
                </div>
                <div className="admin-resolve-option">
                  <a href={editHref} className="submission-secondary-btn admin-btn-link">Update the listing</a>
                  <p className="admin-muted">The link, email or details changed. Saving a new link closes this problem.</p>
                </div>
                <div className="admin-resolve-option">
                  <button type="button" className="submission-secondary-btn" onClick={() => setDialog('closed')}>The service has closed</button>
                  <p className="admin-muted">Archives the listing so it’s hidden from the public.</p>
                </div>
                <div className="admin-resolve-option">
                  <button type="button" className="submission-secondary-btn" onClick={() => setDialog('keep')}>Keep the link as it is</button>
                  <p className="admin-muted">For a site that works for people but blocks the checker.</p>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="admin-stack">
          <div className="admin-fieldset">
            <h2 className="admin-section-title">Follow-up notes</h2>
            {flag.notes.length === 0 ? (
              <p className="admin-muted">No notes yet. Add one when you call or email, so the next person knows where things stand.</p>
            ) : (
              <ol className="admin-notes">
                {flag.notes.map((n, i) => (
                  <li key={i}>
                    <span className="admin-muted">{formatDate(n.at, true)}{n.by && ` · ${n.by}`}</span>
                    <p>{n.text}</p>
                  </li>
                ))}
              </ol>
            )}
            <form className="admin-note-form" onSubmit={saveNote}>
              <div className="submission-field">
                <label htmlFor="flag-note">Add a note</label>
                <textarea
                  id="flag-note"
                  rows="2"
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  placeholder="For example: called, left a voicemail"
                />
              </div>
              <button type="submit" className="submission-secondary-btn admin-btn-sm" disabled={!noteText.trim()}>Add note</button>
            </form>
          </div>

          <div className="admin-fieldset">
            <h2 className="admin-section-title">Check history</h2>
            <ol className="admin-history">
              {recent.map((check) => (
                <li key={check.at}>
                  <span>{formatDate(check.at)}</span>
                  <span className={check.result === 'ok' ? 'admin-history-ok' : 'admin-history-fail'}>
                    {check.result === 'ok' ? 'Passed' : PROBLEMS[check.result]?.label ?? 'Failed'}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>

      {dialog === 'closed' && (
        <ConfirmDialog
          title="Archive this listing?"
          confirmLabel="Archive listing"
          cancelLabel="Cancel"
          tone="danger"
          onConfirm={confirmClosed}
          onCancel={() => setDialog(null)}
        >
          <p>People searching the directory will no longer find <strong>{listing.programName}</strong>. You can publish it again later.</p>
          <ReasonField value={reason} onChange={setReason} placeholder="For example: confirmed by phone that the program ended in October" />
        </ConfirmDialog>
      )}

      {dialog === 'keep' && (
        <ConfirmDialog
          title="Keep this link as it is?"
          confirmLabel="Keep the link"
          cancelLabel="Cancel"
          onConfirm={confirmKeep}
          onCancel={() => setDialog(null)}
        >
          <p>This problem is closed and won’t show again unless the link changes.</p>
          <ReasonField value={reason} onChange={setReason} placeholder="For example: the site loads fine in a browser" />
        </ConfirmDialog>
      )}
    </section>
  )
}

function ReasonField({ value, onChange, placeholder }) {
  return (
    <div className="submission-field admin-dialog-field">
      <label htmlFor="flag-reason">Note (for staff)</label>
      <textarea id="flag-reason" rows="3" value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </div>
  )
}

function Detail({ label, wide, children }) {
  return (
    <div className={wide ? 'admin-detail admin-detail--wide' : 'admin-detail'}>
      <dt>{label}</dt>
      <dd>{children || <span className="admin-muted">Not given</span>}</dd>
    </div>
  )
}
