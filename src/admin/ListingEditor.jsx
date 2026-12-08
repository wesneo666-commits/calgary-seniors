import { cloneElement, useEffect, useMemo, useRef, useState } from 'react'
import ProgramCard from '../components/ProgramCard.jsx'
import ProgramDetail from '../components/ProgramDetail.jsx'
import {
  STATUSES, blankListing, clearFlash, createListing, getListing, getSubmission, listHash, markJustAdded, markSubmissionAdded, peekFlash,
  rememberLastEdited, setFlash, updateListing, useHistory, useLinkFlags, useListings,
} from './store.js'
import { FIELD_LABELS, PROBLEMS, streakText } from './linkChecks.js'
import { listingFromSubmission } from './submissions.js'
import ConfirmDialog from './ConfirmDialog.jsx'
import ListingHistory from './ListingHistory.jsx'
import {
  CADENCE_OPTIONS, COST_OPTIONS, FORMAT_OPTIONS, POPULATION_OPTIONS,
  QUADRANT_OPTIONS, SERVICE_AREA_OPTIONS, serviceTypesFor,
} from './fieldOptions.js'
import {
  ADDRESS_FIELDS, PROVINCES, addressPartsFrom, addressToForm, composeAddress, formatPostal, isValidPostal, parseAddress,
} from './address.js'

const SAVE_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘S' : 'Ctrl+S'

const STATUS_LABEL = Object.fromEntries(STATUSES.map((s) => [s.value, s.label]))

// What the save banner says, by the status the listing was saved with.
const SAVED_MESSAGE = {
  published: 'Saved. This listing shows in the public directory.',
  draft: 'Saved as a draft. It’s hidden from the public.',
  archived: 'Archived. It’s hidden from the public and can be published again later.',
}

const ADDED_MESSAGE = {
  published: 'Listing added. It shows in the public directory.',
  draft: 'Listing added as a draft. It’s hidden from the public until you publish it.',
}

const FROM_SUBMISSION_NOTE = ' The submission is marked as added.'

const STATUS_HELP = {
  published: 'Shown in the public directory.',
  draft: 'Hidden from the public while it’s being worked on.',
  archived: 'Removed from the directory. It can be published again later.',
}

// The form edits keywords as one comma-separated line, and the address as
// separate parts.
function toFormValues(listing) {
  return { ...listing, keywords: listing.keywords.join(', '), ...addressToForm(listing) }
}

function fromFormValues(values, original) {
  const keywords = values.keywords.split(',').map((k) => k.trim()).filter(Boolean)
  const areasChanged = values.serviceArea.join('|') !== original.serviceArea.join('|')
  const rest = { ...values }
  for (const field of ADDRESS_FIELDS) delete rest[field]
  return {
    ...rest,
    keywords,
    // The public site shows one address line, rebuilt from the parts.
    address: composeAddress(values),
    addressParts: addressPartsFrom(values),
    // Service types follow the areas picked. Left alone when the areas
    // weren't touched, so saving never rewrites a listing's types by surprise.
    determinant: areasChanged ? serviceTypesFor(values.serviceArea) : original.determinant,
  }
}

export default function ListingEditor({ id, params, onDirtyChange }) {
  const listings = useListings()
  // "Create draft listing" on a submission opens #/listings/new?from=<id>.
  const fromId = id === 'new' ? params?.get('from') : null
  const [submission] = useState(() => (fromId ? getSubmission(fromId) : null))
  const [blank] = useState(() => (submission ? listingFromSubmission(submission) : blankListing()))
  if (id === 'new') {
    return <EditorForm key={`new-${fromId ?? ''}`} listing={blank} isNew submission={submission} onDirtyChange={onDirtyChange} />
  }
  const listing = listings.find((item) => item.id === id)
  if (!listing) {
    return (
      <section className="admin-panel">
        <a href={listHash()} className="admin-back-link">← Back to listings</a>
        <h1 id="admin-page-title" tabIndex="-1">Listing not found</h1>
        <p>This listing may have been removed, or the link is wrong.</p>
      </section>
    )
  }
  // Keyed by id so moving to another listing starts with a fresh form.
  return <EditorForm key={listing.id} listing={listing} onDirtyChange={onDirtyChange} />
}

function EditorForm({ listing, isNew = false, submission = null, onDirtyChange }) {
  const initial = useMemo(() => toFormValues(listing), [listing])
  const [values, setValues] = useState(initial)
  // A new listing compares against an empty form, so one filled in from a
  // submission can be saved straight away.
  const [savedValues, setSavedValues] = useState(() => (isNew ? toFormValues(blankListing()) : initial))
  const backHref = submission ? `#/submissions/${encodeURIComponent(submission.id)}` : listHash()
  const backLabel = submission ? '← Back to the submission' : '← Back to listings'
  // A listing just added arrives here with its "added" message.
  const [message, setMessage] = useState(peekFlash)
  useEffect(() => { clearFlash() }, [])
  const [areaError, setAreaError] = useState(false)
  const [postalError, setPostalError] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [confirmHide, setConfirmHide] = useState(false)
  // Why this save was made. Kept with the change history, not the listing.
  const [changeReason, setChangeReason] = useState('')
  const history = useHistory()
  const openFlags = useLinkFlags().filter((f) => f.listingId === listing.id && f.status === 'open' && !isNew)
  const previewButtonRef = useRef(null)
  const bannerRef = useRef(null)

  const dirty = JSON.stringify(values) !== JSON.stringify(savedValues)
  const preview = { ...listing, ...fromFormValues(values, listing) }
  const wasPublished = savedValues.status === 'published'
  const willPublish = values.status === 'published'
  const hiding = wasPublished && !willPublish
  let saveLabel = hiding ? 'Save and hide from the public' : (!wasPublished && willPublish ? 'Save and publish' : 'Save changes')
  if (isNew) saveLabel = willPublish ? 'Add and publish' : 'Add as draft'
  const statusChoices = isNew ? STATUSES.filter((s) => s.value !== 'archived') : STATUSES

  // Tell the app about unsaved changes so every way out can ask first, and
  // warn before the tab is closed or reloaded.
  useEffect(() => {
    onDirtyChange?.(dirty)
    if (!dirty) return
    const warn = (event) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, onDirtyChange])
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange])

  useEffect(() => {
    if (isNew) {
      document.title = 'New listing · EngAGE Admin'
      return
    }
    rememberLastEdited(listing.id)
    document.title = `${savedValues.programName} · Edit · EngAGE Admin`
  }, [isNew, listing.id, savedValues.programName])

  function set(field, value) {
    setValues((current) => ({ ...current, [field]: value }))
    setMessage('')
    if (field === 'serviceArea' && value.length > 0) setAreaError(false)
    if (field === 'addressPostal' && isValidPostal(value)) setPostalError(false)
  }

  // Switching between the two address forms carries the text across, so
  // nothing typed is lost either way.
  function toggleMultipleAddresses(multiple) {
    setMessage('')
    setPostalError(false)
    setValues((current) => {
      if (multiple) {
        const line = composeAddress({ ...current, addressMultiple: false })
        return { ...current, addressMultiple: true, addressNotes: current.addressNotes || line }
      }
      const parsed = current.addressStreet ? {} : parseAddress(current.addressNotes)
      return parsed.addressMultiple
        ? { ...current, addressMultiple: false }
        : { ...current, ...parsed, addressMultiple: false, addressNotes: current.addressNotes }
    })
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (values.serviceArea.length === 0) {
      setAreaError(true)
      const group = document.getElementById('field-serviceArea')
      group?.scrollIntoView({ block: 'start' })
      group?.focus({ preventScroll: true })
      return
    }
    if (!values.addressMultiple && !isValidPostal(values.addressPostal)) {
      setPostalError(true)
      const input = document.getElementById('field-addressPostal')
      input?.scrollIntoView({ block: 'center' })
      input?.focus({ preventScroll: true })
      return
    }
    // Hiding a listing changes what seniors can find, so it is confirmed.
    if (hiding) {
      setConfirmHide(true)
      return
    }
    save()
  }

  function save() {
    setConfirmHide(false)
    if (isNew) {
      const added = submission ? `Added from a submission by ${submission.contactName || submission.contactEmail}.` : ''
      const id = createListing({ ...fromFormValues(values, listing), origin: submission ? 'submission' : 'staff' }, {
        note: [added, changeReason.trim()].filter(Boolean).join(' '),
      })
      if (submission) markSubmissionAdded(submission.id, id)
      setFlash(ADDED_MESSAGE[values.status] + (submission ? FROM_SUBMISSION_NOTE : ''))
      markJustAdded(id)
      // Saved, so leaving isn't "unsaved changes". replace() swaps the address
      // without a history entry: Back returns to the list, not the blank form.
      onDirtyChange?.(false)
      window.location.replace(`#/listings/${encodeURIComponent(id)}`)
      window.scrollTo({ top: 0 })
      return
    }
    const saved = fromFormValues(values, listing)
    const closesFlag = openFlags.some((flag) => saved.status === 'archived' || !String(saved[flag.field] ?? '').includes(flag.url))
    updateListing(listing.id, saved, { note: changeReason.trim() })
    setSavedValues(values)
    setChangeReason('')
    setMessage(SAVED_MESSAGE[values.status] + (closesFlag ? ' The link problem is closed.' : ''))
    // Report the save at the top, where the person can see it.
    window.scrollTo({ top: 0 })
  }

  // Focus the save banner once it renders. This runs after the confirm
  // dialog's own cleanup, which would otherwise return focus to Save.
  useEffect(() => {
    if (message) bannerRef.current?.focus({ preventScroll: true })
  }, [message])

  // Ctrl+S / Cmd+S saves, instead of the browser's "Save page" dialog.
  const formRef = useRef(null)
  useEffect(() => {
    function onKey(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        if (dirty && !document.querySelector('dialog[open]')) formRef.current?.requestSubmit()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [dirty])

  // Leaving goes through the app's unsaved-changes check.
  function handleCancel() {
    window.location.hash = backHref
  }

  // After an undo, the form shows the listing as it now is.
  function handleUndone() {
    const next = toFormValues(getListing(listing.id))
    setValues(next)
    setSavedValues(next)
    setMessage('')
  }

  function closePreview() {
    setPreviewOpen(false)
    requestAnimationFrame(() => previewButtonRef.current?.focus())
  }

  const text = (field) => ({
    id: `field-${field}`,
    name: field,
    value: values[field] ?? '',
    onChange: (event) => set(field, event.target.value),
  })

  return (
    <section className="admin-editor">
      <a href={backHref} className="admin-back-link">{backLabel}</a>
      <div className="admin-page-head admin-editor-head">
        <div>
          <h1 id="admin-page-title" tabIndex="-1">{isNew ? 'New listing' : savedValues.programName}</h1>
          {isNew && submission ? (
            <p className="admin-editor-meta">Filled in from a submission. Check it, fill in the rest, and it saves as a draft unless you choose Published.</p>
          ) : isNew ? (
            <p className="admin-editor-meta">Fill in what you know. Starred fields are required. It saves as a draft unless you choose Published.</p>
          ) : (
          <p className="admin-editor-meta">
            <span className={`admin-status admin-status--${savedValues.status}`}>{STATUS_LABEL[savedValues.status]}</span>
            <span>{savedValues.organization}</span>
            <span>Last updated {listing.lastUpdated || 'never'}</span>
            <button
              type="button"
              className="admin-text-btn"
              onClick={() => {
                const panel = document.getElementById('change-history')
                panel?.scrollIntoView({ block: 'start' })
                panel?.focus({ preventScroll: true })
              }}
            >
              Change history
            </button>
            {savedValues.status === 'published' && !listing.addedInAdmin && (
              <a href={`${import.meta.env.BASE_URL}?program=${encodeURIComponent(listing.id)}`} target="_blank" rel="noreferrer">
                View on public site<span className="sr-only"> (opens in a new tab)</span>
              </a>
            )}
          </p>
          )}
        </div>
      </div>

      {message && (
        <div className={`admin-banner admin-banner--${savedValues.status}`} role="status" tabIndex="-1" ref={bannerRef}>
          <p>{message}</p>
          <a href={listHash()}>Back to listings</a>
        </div>
      )}

      {submission && (
        <div className="admin-outcome admin-outcome--info">
          <p>
            <strong>From {submission.contactName || 'a member of the public'}</strong> ({submission.relationship.toLowerCase()}), who chose
            {' '}“{submission.serviceType}”. Still to do: pick the service types, write a short description that fits the
            result cards, and add the service’s own phone and email. Their contact details aren’t copied in.
            {' '}<a href={backHref}>View the submission</a>
          </p>
        </div>
      )}

      {openFlags.length > 0 && (
        <div className="admin-outcome admin-outcome--warning" role="note">
          <p><strong>The nightly link check found {openFlags.length === 1 ? 'a problem' : 'problems'} with this listing.</strong> Saving with a new link, or archiving the listing, closes it.</p>
          <ul className="admin-duplicate-list">
            {openFlags.map((flag) => (
              <li key={flag.id}>
                <a href={`#/link-checks/${encodeURIComponent(flag.id)}`}>{FIELD_LABELS[flag.field]}: {PROBLEMS[flag.problem]?.label}</a>
                <span className="admin-muted">{streakText(flag)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <form className="admin-editor-layout" onSubmit={handleSubmit} ref={formRef}>
        <div className="admin-editor-main">
          <fieldset className="admin-fieldset">
            <legend>About the service</legend>
            <Field label="Organization" required><input {...text('organization')} required /></Field>
            <Field label="Service name" required><input {...text('programName')} required /></Field>
            <Field label="Short description" required help="Shown on the result cards. One or two sentences.">
              <textarea {...text('shortDescription')} rows="2" required />
            </Field>
            <Field label="Full description" required help="Shown on the listing’s detail page.">
              <textarea {...text('description')} rows="5" required />
            </Field>
          </fieldset>

          <fieldset className="admin-fieldset" id="field-serviceArea" tabIndex="-1" aria-describedby={areaError ? 'serviceArea-error' : undefined}>
            <legend>Service types <span aria-hidden="true">*</span></legend>
            <p className="submission-help-text">
              Tick every service type that fits. These are the choices people see in the directory’s Service type filter.
              The group headings (Stay Healthy, Get Help and the rest) are added for you.
            </p>
            {areaError && <p id="serviceArea-error" className="submission-error" role="alert">Pick at least one service type.</p>}
            <div className="admin-category-groups">
              {SERVICE_AREA_OPTIONS.map(({ group, options }) => (
                <CheckboxGroup
                  key={group}
                  legend={group}
                  name="serviceArea"
                  options={options}
                  values={values.serviceArea}
                  onChange={(next) => set('serviceArea', next)}
                  showRetired={false}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="admin-fieldset">
            <legend>Who it’s for and how to get it</legend>
            <Field label="Who can use it (eligibility)"><textarea {...text('eligibility')} rows="2" /></Field>
            <Field label="How to access it"><textarea {...text('howToAccess')} rows="3" /></Field>
            <CheckboxGroup legend="Who it’s meant for" name="intendedPopulation" options={POPULATION_OPTIONS} values={values.intendedPopulation} onChange={(next) => set('intendedPopulation', next)} />
            <CheckboxGroup legend="Cost" name="cost" options={COST_OPTIONS} values={values.cost} onChange={(next) => set('cost', next)} />
            <Field label="Cost details"><input {...text('costDetails')} /></Field>
            <CheckboxGroup legend="How it’s offered" name="format" options={FORMAT_OPTIONS} values={values.format} onChange={(next) => set('format', next)} />
            <CheckboxGroup legend="How often" name="cadence" options={CADENCE_OPTIONS} values={values.cadence} onChange={(next) => set('cadence', next)} />
            <CheckboxGroup legend="Areas of Calgary served" name="quadrant" options={QUADRANT_OPTIONS} values={values.quadrant} onChange={(next) => set('quadrant', next)} />
          </fieldset>

          <fieldset className="admin-fieldset">
            <legend>Contact details</legend>
            <div className="admin-field-grid">
              <Field label="Phone" help="One number per line. Add a label first if it helps, like “Toll-free: 1-888-555-0100”.">
                <textarea {...text('phone')} rows="1" className="admin-autogrow" />
              </Field>
              <Field label="Email" help="An email address, or a note such as “Contact form: https://…”."><input {...text('email')} inputMode="email" /></Field>
              <Field label="Fax"><input {...text('fax')} inputMode="tel" /></Field>
              <Field label="Organization website"><input {...text('orgWebsite')} inputMode="url" placeholder="https://" /></Field>
              <Field label="Service website"><input {...text('programWebsite')} inputMode="url" placeholder="https://" /></Field>
            </div>

            <fieldset className="admin-checkbox-group admin-address">
              <legend>Address</legend>
              <label className="admin-choice">
                <input
                  type="checkbox"
                  checked={values.addressMultiple}
                  onChange={(event) => toggleMultipleAddresses(event.target.checked)}
                />
                <span>Several locations, or no fixed address</span>
              </label>
              {values.addressMultiple ? (
                <Field label="Locations" help="One location per line, with a label if it helps, like “Beltline: 1005 11 Ave SW”. Or describe where it happens.">
                  <textarea {...text('addressNotes')} rows="3" />
                </Field>
              ) : (
                <div className="admin-address-grid">
                  <Field label="Street address" help="Include the unit or suite, like “Suite 201, 2616 18 Street NE”.">
                    <input {...text('addressStreet')} autoComplete="off" />
                  </Field>
                  <Field label="City"><input {...text('addressCity')} autoComplete="off" /></Field>
                  <Field label="Province">
                    <select {...text('addressProvince')}>
                      {PROVINCES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Postal code">
                    <input
                      {...text('addressPostal')}
                      autoComplete="off"
                      maxLength={7}
                      placeholder="T2P 1A1"
                      className="admin-postal"
                      aria-invalid={postalError || undefined}
                      aria-describedby={postalError ? 'addressPostal-error' : undefined}
                      onBlur={(event) => {
                        const value = event.target.value
                        if (value.trim() && isValidPostal(value)) set('addressPostal', formatPostal(value))
                        else if (value.trim()) setPostalError(true)
                      }}
                    />
                  </Field>
                  {postalError && (
                    <p id="addressPostal-error" className="submission-error admin-address-error" role="alert">
                      Enter a postal code like T2P 1A1, or leave it blank.
                    </p>
                  )}
                </div>
              )}
            </fieldset>
          </fieldset>

          <fieldset className="admin-fieldset">
            <legend>Notes and search</legend>
            <Field label="Important notes" help="Shown on the detail page, for things like waitlists or closures.">
              <textarea {...text('importantNotes')} rows="2" />
            </Field>
            <Field label="Search keywords" help="Extra words people might search for, separated by commas.">
              <input {...text('keywords')} />
            </Field>
          </fieldset>

          <fieldset className="admin-fieldset">
            <legend>For staff only</legend>
            <Field label="Internal notes" help="Never shown to the public. Record why something was changed, removed or kept, or anything the next person should know.">
              <textarea {...text('internalNotes')} rows="3" />
            </Field>
          </fieldset>

          {!isNew && <ListingHistory listing={listing} hasUnsavedChanges={dirty} onUndone={handleUndone} />}
        </div>

        <aside className="admin-editor-side">
          <fieldset className="admin-fieldset admin-status-fieldset">
            <legend>Status</legend>
            {statusChoices.map((status) => (
              <label key={status.value} className="admin-choice admin-choice--radio">
                <input
                  type="radio"
                  name="status"
                  value={status.value}
                  checked={values.status === status.value}
                  onChange={() => set('status', status.value)}
                />
                <span>
                  <span className={`admin-status admin-status--${status.value}`}>{status.label}</span>
                  <span className="admin-muted">{STATUS_HELP[status.value]}</span>
                </span>
              </label>
            ))}
          </fieldset>

          <div className="admin-fieldset admin-origin">
            <h2 className="admin-preview-title">Where this listing came from</h2>
            <p>{originText(listing, history, isNew, submission)}</p>
          </div>

          <div className="admin-fieldset admin-preview">
            <h2 className="admin-preview-title">
              {willPublish ? 'How it looks in the directory' : 'Hidden from the public. If published, it would look like this:'}
            </h2>
            {preview.programName.trim() ? (
              <>
                <div inert="">
                  <ProgramCard program={preview} onSelect={() => {}} />
                </div>
                <button type="button" className="submission-secondary-btn" ref={previewButtonRef} onClick={() => setPreviewOpen(true)}>
                  Preview the full listing
                </button>
              </>
            ) : (
              <p className="admin-muted">The preview appears once the listing has a service name.</p>
            )}
          </div>
        </aside>

        <div className="admin-editor-actions">
          <p className="admin-save-message">
            {dirty ? 'You have unsaved changes.' : (isNew ? 'Nothing entered yet.' : 'No unsaved changes.')}
            <span className="admin-shortcut-hint" aria-hidden="true"> {SAVE_SHORTCUT} to save</span>
          </p>
          {dirty && (
            <div className="submission-field admin-change-reason">
              <label htmlFor="change-reason">Reason for this change <span className="admin-muted">(optional)</span></label>
              <input
                id="change-reason"
                value={changeReason}
                onChange={(event) => setChangeReason(event.target.value)}
                placeholder="For example: new hours on their website"
              />
            </div>
          )}
          <button type="button" className="submission-secondary-btn" onClick={handleCancel}>Cancel</button>
          <button type="submit" className={`submission-primary-btn${hiding ? ' admin-btn-danger' : ''}`} disabled={!dirty}>{saveLabel}</button>
        </div>
      </form>

      {previewOpen && (
        <ProgramDetail program={preview} onClose={closePreview} backLabel="← Back to editing" />
      )}

      {confirmHide && (
        <ConfirmDialog
          title="Hide this listing from the public?"
          confirmLabel={values.status === 'archived' ? 'Archive listing' : 'Move to drafts'}
          cancelLabel="Cancel"
          tone="danger"
          onConfirm={save}
          onCancel={() => setConfirmHide(false)}
        >
          <p>People searching the directory will no longer find <strong>{values.programName}</strong>. You can publish it again at any time.</p>
        </ConfirmDialog>
      )}
    </section>
  )
}

function Field({ label, required, help, children }) {
  const id = children.props.id
  const helpId = help ? `${id}-help` : undefined
  return (
    <div className="submission-field">
      <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
      {helpId ? cloneElement(children, { 'aria-describedby': helpId }) : children}
      {help && <p id={helpId} className="submission-help-text">{help}</p>}
    </div>
  )
}

// A value the listing has but the list no longer offers, such as "Unknown"
// or "Fax", still shows, ticked, so staff can see it and untick it. Once
// unticked it's gone from the list.
// The service-type groups share one list of values, so they skip this.
function CheckboxGroup({ legend, name, options, values, onChange, showRetired = true }) {
  function toggle(value) {
    onChange(values.includes(value) ? values.filter((v) => v !== value) : [...values, value])
  }
  const offered = new Set(options.map((option) => option.value))
  const retired = !showRetired ? [] : values.filter((value) => !offered.has(value))
    .map((value) => ({ value, label: `${value} (no longer used)` }))
  return (
    <fieldset className="admin-checkbox-group">
      <legend>{legend}</legend>
      {retired.length > 0 && (
        <p className="submission-help-text">Values marked “no longer used” came from the original data. Untick them, and move any detail into the text fields.</p>
      )}
      <div className="admin-checkbox-grid">
        {[...options, ...retired].map((option) => (
          <label key={option.value} className="admin-choice">
            <input
              type="checkbox"
              name={name}
              value={option.value}
              checked={values.includes(option.value)}
              onChange={() => toggle(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// Where a listing came from: the original directory, a public submission, or
// added by staff, and whether it has been changed since.
function originText(listing, history, isNew, submission) {
  if (isNew) return submission ? 'Will be marked as added from a public submission.' : 'Will be marked as added by staff.'
  const start = listing.origin === 'submission'
    ? 'Added from a public submission'
    : listing.addedInAdmin ? 'Added by staff' : 'Part of the original directory'
  const edits = history.filter((entry) => entry.listingId === listing.id && entry.action === 'edited')
  if (edits.length === 0) return `${start}. Not changed since.`
  const last = new Date(edits[edits.length - 1].at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })
  return `${start}. Changed ${edits.length === 1 ? 'once' : `${edits.length} times`} since, most recently ${last}.`
}
