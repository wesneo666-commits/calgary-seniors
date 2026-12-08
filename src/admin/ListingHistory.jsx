import { useEffect, useMemo, useRef, useState } from 'react'
import { STATUSES, canUndo, shownFields, undoChange, useHistory } from './store.js'
import { formatDate } from './linkChecks.js'
import ConfirmDialog from './ConfirmDialog.jsx'

const FIELD_LABELS = {
  organization: 'Organization',
  programName: 'Service name',
  shortDescription: 'Short description',
  description: 'Full description',
  serviceArea: 'Service types',
  determinant: 'Service groups',
  eligibility: 'Who can use it',
  howToAccess: 'How to access it',
  intendedPopulation: 'Who it’s meant for',
  cost: 'Cost',
  costDetails: 'Cost details',
  format: 'How it’s offered',
  cadence: 'How often',
  quadrant: 'Areas of Calgary served',
  phone: 'Phone',
  email: 'Email',
  fax: 'Fax',
  orgWebsite: 'Organization website',
  programWebsite: 'Service website',
  address: 'Address',
  importantNotes: 'Important notes',
  internalNotes: 'Internal notes',
  keywords: 'Search keywords',
  source: 'Where this information came from',
  status: 'Status',
}
const label = (field) => FIELD_LABELS[field] ?? field
const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]))

const STATUS_SUMMARY = {
  published: 'Published',
  draft: 'Moved to drafts',
  archived: 'Archived',
}

const SHOW_AT_FIRST = 5

// "Dec 3, 2026, 10:04 a.m." already ends in a full stop.
const sentence = (text) => (text.endsWith('.') ? text : `${text}.`)

function listOf(names) {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function summary(entry) {
  if (entry.action === 'created') return 'Listing added'
  const fields = shownFields(entry)
  if (fields.length === 1 && fields[0] === 'status') return STATUS_SUMMARY[entry.after.status] ?? 'Changed status'
  const names = fields.map(label)
  return names.length <= 3 ? `Changed ${listOf(names)}` : `Changed ${names.length} fields`
}

function formatValue(field, value) {
  if (field === 'status') return STATUS_LABEL[value] ?? value
  if (Array.isArray(value)) return value.length ? value.join(', ') : ''
  return value ?? ''
}

export default function ListingHistory({ listing, hasUnsavedChanges, onUndone }) {
  const allHistory = useHistory()
  const entries = useMemo(
    () => allHistory.filter((entry) => entry.listingId === listing.id).reverse(),
    [allHistory, listing.id]
  )
  const [showAll, setShowAll] = useState(false)
  const [undoing, setUndoing] = useState(null)
  const [undoneMessage, setUndoneMessage] = useState('')
  const statusRef = useRef(null)
  const visible = showAll ? entries : entries.slice(0, SHOW_AT_FIRST)

  function confirmUndo() {
    const entry = undoing
    setUndoing(null)
    if (undoChange(entry.id, sentence(`Undid the change from ${formatDate(entry.at, true)}`))) {
      onUndone?.()
      setUndoneMessage('Change undone and saved. The fields above show the restored values.')
    }
  }

  // New edits make the "undone" message out of date.
  useEffect(() => {
    if (hasUnsavedChanges) setUndoneMessage('')
  }, [hasUnsavedChanges])

  // Runs after the dialog has closed and handed focus back.
  useEffect(() => {
    if (undoneMessage) statusRef.current?.focus({ preventScroll: true })
  }, [undoneMessage])

  return (
    <section className="admin-fieldset admin-change-history" id="change-history" tabIndex="-1" aria-labelledby="change-history-title">
      <h2 className="admin-preview-title" id="change-history-title">Change history</h2>
      {undoneMessage && (
        <p className="admin-banner admin-banner--neutral" role="status" tabIndex="-1" ref={statusRef}>{undoneMessage}</p>
      )}

      {entries.length === 0 ? (
        <p className="admin-muted">
          No changes made in the admin yet.
          {!listing.addedInAdmin && listing.lastUpdated && ` The details came from the original directory data, last updated ${listing.lastUpdated}.`}
        </p>
      ) : (
        <ol className="admin-changes">
          {visible.map((entry) => {
            const fields = shownFields(entry)
            const undoable = canUndo(entry)
            return (
              <li key={entry.id}>
                <p className="admin-change-summary">{summary(entry)}</p>
                <p className="admin-muted">{formatDate(entry.at, true)}{entry.by && ` · ${entry.by}`}</p>
                {entry.note && <p className="admin-change-note">{entry.note}</p>}
                {fields.length > 0 && (
                  <details className="admin-change-details">
                    <summary>What changed</summary>
                    <dl>
                      {fields.map((field) => (
                        <div key={field}>
                          <dt>{label(field)}</dt>
                          <dd>
                            <span className="admin-change-before">
                              <span className="sr-only">Before: </span>
                              {formatValue(field, entry.before[field]) || <em>empty</em>}
                            </span>
                            <span className="admin-change-after">
                              <span className="sr-only">After: </span>
                              {formatValue(field, entry.after[field]) || <em>empty</em>}
                            </span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
                {undoable && (
                  hasUnsavedChanges
                    ? <p className="admin-muted">Save or cancel your edits to undo this change.</p>
                    : (
                      <button type="button" className="admin-text-btn" onClick={() => setUndoing(entry)}>
                        Undo this change
                      </button>
                    )
                )}
              </li>
            )
          })}
        </ol>
      )}

      {entries.length > SHOW_AT_FIRST && (
        <button type="button" className="admin-text-btn" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show recent changes only' : `Show all ${entries.length} changes`}
        </button>
      )}

      {undoing && (
        <ConfirmDialog
          title="Undo this change?"
          confirmLabel="Undo change"
          cancelLabel="Cancel"
          onConfirm={confirmUndo}
          onCancel={() => setUndoing(null)}
        >
          <p>
            {sentence(`${listOf(shownFields(undoing).map(label))} will go back to how ${shownFields(undoing).length === 1 ? 'it was' : 'they were'} before ${formatDate(undoing.at, true)}`)}
            {undoing.after.status !== undefined && undoing.before.status === 'published' && ' The listing will show in the public directory again.'}
            {undoing.after.status === 'published' && ' The listing will be hidden from the public.'}
          </p>
          <p>The undo is saved in the history too.</p>
        </ConfirmDialog>
      )}
    </section>
  )
}
