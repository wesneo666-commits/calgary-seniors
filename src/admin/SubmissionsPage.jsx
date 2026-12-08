import { useEffect, useMemo, useRef, useState } from 'react'
import {
  declineSubmission, reopenSubmission, useListings, useSubmissions,
} from './store.js'
import { SUBMISSION_STATUSES, findPossibleDuplicates, formatReceived } from './submissions.js'
import ConfirmDialog from './ConfirmDialog.jsx'

const STATUS_LABEL = Object.fromEntries(SUBMISSION_STATUSES.map((s) => [s.value, s.label]))

const EMPTY_MESSAGE = {
  new: 'No new submissions. Everything sent in has been reviewed.',
  added: 'No submissions have been added as listings yet.',
  declined: 'No submissions have been declined.',
  '': 'No submissions yet.',
}

// ─── Queue ──────────────────────────────────────────────────────

export function SubmissionsQueue({ params }) {
  const submissions = useSubmissions()
  const listings = useListings()
  const [status, setStatus] = useState(() => {
    const value = params.get('status')
    return value === null ? 'new' : (STATUS_LABEL[value] || value === '' ? value : 'new')
  })

  const counts = useMemo(() => Object.fromEntries(
    SUBMISSION_STATUSES.map((s) => [s.value, submissions.filter((sub) => sub.status === s.value).length])
  ), [submissions])

  const rows = useMemo(
    () => submissions
      .filter((sub) => !status || sub.status === status)
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
    [submissions, status]
  )

  useEffect(() => {
    const hash = status === 'new' ? '#/submissions' : `#/submissions?status=${status}`
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash)
  }, [status])

  return (
    <section>
      <div className="admin-page-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">Submissions</h1>
          <p className="admin-muted">
            Services sent in through the public “Submit a service” form. Review each one, then add it as a draft listing or decline it.
          </p>
        </div>
      </div>

      <p className="admin-prototype-note admin-submissions-note">
        <strong>Prototype:</strong> these are sample submissions. The public form doesn’t send anything yet.
      </p>

      <div className="admin-filters admin-filters--compact">
        <div className="submission-field">
          <label htmlFor="submission-status">Show</label>
          <select id="submission-status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {SUBMISSION_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label} ({counts[s.value]})</option>
            ))}
            <option value="">All ({submissions.length})</option>
          </select>
        </div>
      </div>

      <p className="admin-result-count" role="status">
        {rows.length === 0 ? EMPTY_MESSAGE[status] : `${rows.length} ${rows.length === 1 ? 'submission' : 'submissions'}, newest first`}
      </p>

      {rows.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Service type</th>
                <th scope="col">Sent by</th>
                <th scope="col">Received</th>
                <th scope="col">Status</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((sub) => {
                const duplicate = sub.status === 'new' && findPossibleDuplicates(sub, listings).length > 0
                return (
                  <tr key={sub.id}>
                    <td>
                      <span className="admin-row-title">{sub.programName}</span>
                      {duplicate && <span className="admin-flag-tag">Possible duplicate</span>}
                      <span className="admin-muted">{sub.organization}</span>
                    </td>
                    <td>{sub.serviceType}</td>
                    <td>
                      <span className="admin-sent-by">{sub.contactName || sub.contactEmail}</span>
                      <span className="admin-muted">{sub.relationship}</span>
                    </td>
                    <td className="admin-nowrap">{formatReceived(sub.receivedAt)}</td>
                    <td><span className={`admin-status admin-status--sub-${sub.status}`}>{STATUS_LABEL[sub.status]}</span></td>
                    <td>
                      <a className="admin-edit-link" href={`#/submissions/${encodeURIComponent(sub.id)}`}>
                        {sub.status === 'new' ? 'Review' : 'View'}<span className="sr-only"> {sub.programName}</span>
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

// ─── One submission ─────────────────────────────────────────────

export function SubmissionDetail({ id }) {
  const submissions = useSubmissions()
  const listings = useListings()
  const submission = submissions.find((sub) => sub.id === id)
  const [declining, setDeclining] = useState(false)
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const bannerRef = useRef(null)

  const duplicates = useMemo(
    () => (submission ? findPossibleDuplicates(submission, listings) : []),
    [submission, listings]
  )

  useEffect(() => {
    if (submission) document.title = `${submission.programName} · Submission · EngAGE Admin`
  }, [submission])

  useEffect(() => {
    if (message) bannerRef.current?.focus({ preventScroll: true })
  }, [message])

  if (!submission) {
    return (
      <section className="admin-panel">
        <a href="#/submissions" className="admin-back-link">← Back to submissions</a>
        <h1 id="admin-page-title" tabIndex="-1">Submission not found</h1>
        <p>It may have been removed, or the link is wrong.</p>
      </section>
    )
  }

  const addedListing = submission.listingId ? listings.find((l) => l.id === submission.listingId) : null
  const decidedOn = submission.decidedAt ? formatReceived(submission.decidedAt) : ''
  const decidedBy = submission.decidedBy ? ` by ${submission.decidedBy}` : ''

  function confirmDecline() {
    declineSubmission(submission.id, reason)
    setDeclining(false)
    setReason('')
    setMessage('Submission declined. Nothing was added to the directory.')
  }

  function reopen() {
    reopenSubmission(submission.id)
    setMessage('Moved back to New.')
  }

  return (
    <section className="admin-submission">
      <a href="#/submissions" className="admin-back-link">← Back to submissions</a>
      <div className="admin-page-head admin-editor-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">{submission.programName}</h1>
          <p className="admin-editor-meta">
            <span className={`admin-status admin-status--sub-${submission.status}`}>{STATUS_LABEL[submission.status]}</span>
            <span>{submission.organization}</span>
            <span>Received {formatReceived(submission.receivedAt, true)}</span>
          </p>
        </div>
        {submission.status === 'new' && (
          <div className="admin-page-actions">
            <button type="button" className="submission-secondary-btn" onClick={() => setDeclining(true)}>Decline</button>
            <a href={`#/listings/new?from=${encodeURIComponent(submission.id)}`} className="submission-primary-btn admin-btn-link">
              Create draft listing
            </a>
          </div>
        )}
      </div>

      {message && (
        <div className="admin-banner admin-banner--neutral" role="status" tabIndex="-1" ref={bannerRef}>
          <p>{message}</p>
          <a href="#/submissions">Back to submissions</a>
        </div>
      )}

      {submission.status === 'added' && (
        <div className="admin-outcome admin-outcome--added">
          <p>
            <strong>Added as a listing</strong> on {decidedOn}{decidedBy}.
            {' '}
            {addedListing
              ? <a href={`#/listings/${encodeURIComponent(addedListing.id)}`}>Open “{addedListing.programName}”</a>
              : 'That listing has since been removed.'}
          </p>
        </div>
      )}

      {submission.status === 'declined' && (
        <div className="admin-outcome admin-outcome--declined">
          <p><strong>Declined</strong> on {decidedOn}{decidedBy}.</p>
          {submission.declineReason && <p>Reason: {submission.declineReason}</p>}
          <button type="button" className="submission-secondary-btn admin-btn-sm" onClick={reopen}>Move back to New</button>
        </div>
      )}

      {submission.status === 'new' && duplicates.length > 0 && (
        <div className="admin-outcome admin-outcome--warning" role="note">
          <p>
            <strong>This may already be in the directory.</strong> If one of these is the same service,
            update that listing instead and decline this submission.
          </p>
          <ul className="admin-duplicate-list">
            {duplicates.map(({ listing, reasons }) => (
              <li key={listing.id}>
                <a href={`#/listings/${encodeURIComponent(listing.id)}`}>{listing.programName}</a>
                <span className="admin-muted">{listing.organization} · {reasons.join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="admin-submission-layout">
        <div className="admin-fieldset">
          <h2 className="admin-section-title">What they sent</h2>
          <dl className="admin-details">
            <Detail label="Organization">{submission.organization}</Detail>
            <Detail label="Service name">{submission.programName}</Detail>
            <Detail label="Main service type">{submission.serviceType}</Detail>
            <Detail label="Organization website">{submission.orgWebsite && <ExternalLink url={submission.orgWebsite} />}</Detail>
            <Detail label="Service web page">{submission.programWebsite && <ExternalLink url={submission.programWebsite} />}</Detail>
            <Detail label="Address">{submission.address}</Detail>
            <Detail label="Areas of Calgary served">{areaNames(submission.areasServed)}</Detail>
            <Detail label="Description" wide>{submission.description}</Detail>
          </dl>
        </div>

        <div className="admin-fieldset">
          <h2 className="admin-section-title">Who sent it</h2>
          <dl className="admin-details">
            <Detail label="Name">{submission.contactName}</Detail>
            <Detail label="Relationship to the service">{submission.relationship}</Detail>
            <Detail label="Email"><a href={`mailto:${submission.contactEmail}`}>{submission.contactEmail}</a></Detail>
            <Detail label="Phone">{submission.contactPhone}</Detail>
          </dl>
          <p className="submission-help-text">
            For follow-up questions only. These details aren’t copied into the listing.
          </p>
        </div>
      </div>

      {declining && (
        <ConfirmDialog
          title="Decline this submission?"
          confirmLabel="Decline submission"
          cancelLabel="Cancel"
          onConfirm={confirmDecline}
          onCancel={() => setDeclining(false)}
        >
          <p>Nothing is added to the directory. You can move it back to New later.</p>
          <div className="submission-field admin-dialog-field">
            <label htmlFor="decline-reason">Reason (for staff)</label>
            <textarea
              id="decline-reason"
              rows="3"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="For example: already listed, outside Calgary, not a service for older adults"
            />
            <p className="submission-help-text">Kept with the submission. Nothing is sent to the person who submitted it.</p>
          </div>
        </ConfirmDialog>
      )}
    </section>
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

function ExternalLink({ url }) {
  if (!url) return null
  return (
    <a href={url} target="_blank" rel="noreferrer">
      {url}<span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

const AREA_NAMES = { 'City-wide': 'City-wide', NW: 'Northwest', NE: 'Northeast', SW: 'Southwest', SE: 'Southeast', Central: 'Central Calgary' }
function areaNames(areas = []) {
  return areas.map((area) => AREA_NAMES[area] ?? area).join(', ')
}
