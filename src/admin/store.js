// Prototype data store. Listings start as a copy of the public dataset and
// live in this browser's localStorage, so edits survive a reload but are not
// shared with anyone else. Storage can be blocked (private windows), so every
// read and write is guarded and the app still works for the current visit.
import { useSyncExternalStore } from 'react'
import seedPrograms from '../data/programs.json'
import seedInternalNotes from '../data/internal-notes.json'
import SAMPLE_SUBMISSIONS from './sampleSubmissions.js'
import SAMPLE_LINK_FLAGS from './sampleLinkChecks.js'

// Bump the version when the seed data is replaced, so browsers holding an
// older copy start again from the new listings.
const LISTINGS_KEY = 'engage-admin-listings-v2'

function seedListings() {
  return seedPrograms.map((program) => ({
    ...program,
    internalNotes: seedInternalNotes[program.id] ?? '',
    status: 'published',
  }))
}

function readStored(key) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage unavailable: changes last until the page is closed.
  }
}

let listings = readStored(LISTINGS_KEY) ?? seedListings()
const listeners = new Set()

function setListings(next) {
  listings = next
  writeStored(LISTINGS_KEY, next)
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useListings() {
  return useSyncExternalStore(subscribe, () => listings)
}

export function getListing(id) {
  return listings.find((listing) => listing.id === id) ?? null
}

// "Month Year", the format the directory already uses for Last updated.
export function currentMonthLabel(date = new Date()) {
  return date.toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })
}

// `note` explains a change made from somewhere other than the editor, such
// as archiving from a link check. It shows in the listing's change history.
export function updateListing(id, changes, { note = '' } = {}) {
  const before = getListing(id)
  setListings(listings.map((listing) => (
    listing.id === id ? { ...listing, ...changes, lastUpdated: currentMonthLabel() } : listing
  )))
  const after = getListing(id)
  recordChange(before, after, note)
  resolveFlagsAfterSave(after)
}

// A new listing starts empty and as a draft, so a half-filled listing is
// never public by accident.
export function blankListing() {
  return {
    id: '', organization: '', programName: '', shortDescription: '', description: '',
    orgWebsite: '', programWebsite: '', eligibility: '', howToAccess: '',
    cadence: [], format: [], cost: [], costDetails: '', importantNotes: '', internalNotes: '',
    phone: '', email: '', fax: '', address: '', quadrant: [],
    determinant: [], serviceArea: [], keywords: [], intendedPopulation: [], source: [],
    lastUpdated: '', status: 'draft',
  }
}

// Ids follow the directory's pattern: p-0686-service-name-in-lowercase.
function nextId(name) {
  const highest = Math.max(0, ...listings.map((l) => Number(/^p-(\d+)/.exec(l.id)?.[1] ?? 0)))
  const slug = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  return `p-${String(highest + 1).padStart(4, '0')}${slug ? `-${slug}` : ''}`
}

export function createListing(data, { note = '' } = {}) {
  const id = nextId(data.programName)
  // addedInAdmin: the public site in this prototype reads the original data
  // file, so it can't show listings added here yet.
  setListings([...listings, { ...data, id, lastUpdated: currentMonthLabel(), addedInAdmin: true }])
  addHistory({ listingId: id, action: 'created', before: {}, after: {}, note })
  return id
}

export function resetDemoData() {
  try {
    localStorage.removeItem(LISTINGS_KEY)
    localStorage.removeItem(SUBMISSIONS_KEY)
    localStorage.removeItem(LINK_FLAGS_KEY)
    localStorage.removeItem(HISTORY_KEY)
  } catch { /* ignore */ }
  setListings(seedListings())
  setSubmissions(SAMPLE_SUBMISSIONS)
  setLinkFlags(SAMPLE_LINK_FLAGS)
  setHistory([])
}

// Requests sent in through the public "Submit a service" form. The public
// form doesn't send anything yet, so the prototype starts from sample
// submissions. Status is new, added (turned into a listing) or declined.
// v2: separate organization and service websites, address and areas served.
const SUBMISSIONS_KEY = 'engage-admin-submissions-v2'
let submissions = readStored(SUBMISSIONS_KEY) ?? SAMPLE_SUBMISSIONS

function setSubmissions(next) {
  submissions = next
  writeStored(SUBMISSIONS_KEY, next)
  listeners.forEach((listener) => listener())
}

export function useSubmissions() {
  return useSyncExternalStore(subscribe, () => submissions)
}

export function getSubmission(id) {
  return submissions.find((submission) => submission.id === id) ?? null
}

function updateSubmission(id, changes) {
  setSubmissions(submissions.map((s) => (s.id === id ? { ...s, ...changes } : s)))
}

const decision = () => ({ decidedAt: new Date().toISOString(), decidedBy: readSession()?.email ?? '' })

export function markSubmissionAdded(id, listingId) {
  updateSubmission(id, { status: 'added', listingId, declineReason: '', ...decision() })
}

export function declineSubmission(id, reason) {
  updateSubmission(id, { status: 'declined', declineReason: reason.trim(), listingId: null, ...decision() })
}

export function reopenSubmission(id) {
  updateSubmission(id, { status: 'new', declineReason: '', listingId: null, decidedAt: null, decidedBy: null })
}

export const STATUSES = [
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Draft' },
  { value: 'archived', label: 'Archived' },
]

// Mock sign-in. Only the email is kept, in sessionStorage, so closing the
// tab signs the person out. No password is stored or checked.
const SESSION_KEY = 'engage-admin-session'

export function readSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeSession(session) {
  try {
    if (session) sessionStorage.setItem(SESSION_KEY, JSON.stringify(session))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch { /* ignore */ }
}

// Where "Back to listings" returns to: the list with the search, filters and
// page the person last used, plus which listing they last opened, so the
// list can bring that row back into view.
const LIST_HASH_KEY = 'engage-admin-list-hash'
const LAST_EDITED_KEY = 'engage-admin-last-edited'

export function rememberListHash(hash) {
  try { sessionStorage.setItem(LIST_HASH_KEY, hash) } catch { /* ignore */ }
}

export function listHash() {
  try { return sessionStorage.getItem(LIST_HASH_KEY) || '#/listings' } catch { return '#/listings' }
}

// A one-time message carried across a page change, such as "Added as a
// draft" after a new listing moves to its own address.
const FLASH_KEY = 'engage-admin-flash'

export function setFlash(message) {
  try { sessionStorage.setItem(FLASH_KEY, message) } catch { /* ignore */ }
}

export function peekFlash() {
  try { return sessionStorage.getItem(FLASH_KEY) || '' } catch { return '' }
}

export function clearFlash() {
  try { sessionStorage.removeItem(FLASH_KEY) } catch { /* ignore */ }
}

// The list jumps to a newly added listing's page once, on the next visit.
const JUST_ADDED_KEY = 'engage-admin-just-added'
export function markJustAdded(id) {
  try { sessionStorage.setItem(JUST_ADDED_KEY, id) } catch { /* ignore */ }
}
export function peekJustAdded() {
  try { return sessionStorage.getItem(JUST_ADDED_KEY) } catch { return null }
}
export function clearJustAdded() {
  try { sessionStorage.removeItem(JUST_ADDED_KEY) } catch { /* ignore */ }
}

export function rememberLastEdited(id) {
  try { sessionStorage.setItem(LAST_EDITED_KEY, id) } catch { /* ignore */ }
}

export function lastEditedId() {
  try { return sessionStorage.getItem(LAST_EDITED_KEY) } catch { return null }
}

// Link problems found by the nightly link-check job, waiting for a person to
// look. The job isn't built yet, so the prototype starts from sample results.
// A flag is open until staff resolve it: link updated, working again,
// service closed (listing archived), or kept as is.
const LINK_FLAGS_KEY = 'engage-admin-link-flags-v1'
let linkFlags = readStored(LINK_FLAGS_KEY) ?? SAMPLE_LINK_FLAGS

function setLinkFlags(next) {
  linkFlags = next
  writeStored(LINK_FLAGS_KEY, next)
  listeners.forEach((listener) => listener())
}

export function useLinkFlags() {
  return useSyncExternalStore(subscribe, () => linkFlags)
}

function updateFlag(id, changes) {
  setLinkFlags(linkFlags.map((flag) => (flag.id === id ? { ...flag, ...changes } : flag)))
}

const note = (text) => ({ at: new Date().toISOString(), by: readSession()?.email ?? '', text: text.trim() })

export function addFlagNote(id, text) {
  const flag = linkFlags.find((f) => f.id === id)
  if (flag && text.trim()) updateFlag(id, { notes: [...flag.notes, note(text)] })
}

export function resolveFlag(id, resolution, text = '') {
  const flag = linkFlags.find((f) => f.id === id)
  if (!flag) return
  updateFlag(id, {
    status: 'resolved',
    resolution,
    resolvedAt: new Date().toISOString(),
    resolvedBy: readSession()?.email ?? '',
    notes: text.trim() ? [...flag.notes, note(text)] : flag.notes,
  })
}

export function reopenFlag(id) {
  updateFlag(id, { status: 'open', resolution: null, resolvedAt: null, resolvedBy: null })
}

// Saving a listing settles its open flags when the save answers them: the
// flagged link is gone or changed, or the listing was archived.
function resolveFlagsAfterSave(listing) {
  if (!listing) return
  const open = linkFlags.filter((f) => f.listingId === listing.id && f.status === 'open')
  for (const flag of open) {
    if (listing.status === 'archived') resolveFlag(flag.id, 'archived')
    else if (!String(listing[flag.field] ?? '').includes(flag.url)) resolveFlag(flag.id, 'updated')
  }
}

// Change history: who changed what on each listing, and when. Each entry
// keeps the values before and after, so a change can be undone. In the real
// backend this is written by the server on every save.
const HISTORY_KEY = 'engage-admin-history-v1'
let history = readStored(HISTORY_KEY) ?? []

function setHistory(next) {
  history = next
  writeStored(HISTORY_KEY, next)
  listeners.forEach((listener) => listener())
}

export function useHistory() {
  return useSyncExternalStore(subscribe, () => history)
}

// Bookkeeping fields aren't shown as changes. addressParts travels with
// address, so it's kept for undo but not listed on its own.
const NOT_SHOWN = new Set(['id', 'lastUpdated', 'addedInAdmin', 'addressParts', 'origin'])
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

function addHistory(entry) {
  setHistory([
    ...history,
    {
      id: `h-${Date.now().toString(36)}-${history.length}`,
      at: new Date().toISOString(),
      by: readSession()?.email ?? '',
      ...entry,
    },
  ])
}

function recordChange(before, after, note, restoredFrom = null) {
  if (!before || !after) return
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !same(before[key], after[key]))
  // A save that changed nothing anyone can see isn't worth an entry.
  if (!keys.some((key) => !NOT_SHOWN.has(key))) return
  const pick = (listing) => Object.fromEntries(keys.filter((k) => k !== 'lastUpdated').map((k) => [k, listing[k] ?? null]))
  addHistory({ listingId: after.id, action: 'edited', before: pick(before), after: pick(after), note, restoredFrom })
}

export function shownFields(entry) {
  return Object.keys(entry.after).filter((key) => !NOT_SHOWN.has(key))
}

// A change can be undone only while the listing still has the values it
// left behind. If someone has edited those fields since, undoing it would
// throw away their work.
export function canUndo(entry) {
  if (entry.action !== 'edited') return false
  const listing = getListing(entry.listingId)
  return Boolean(listing) && Object.keys(entry.after).every((key) => same(listing[key], entry.after[key]))
}

export function undoChange(entryId, note) {
  const entry = history.find((h) => h.id === entryId)
  if (!entry || !canUndo(entry)) return false
  const before = getListing(entry.listingId)
  setListings(listings.map((listing) => (
    listing.id === entry.listingId ? { ...listing, ...entry.before, lastUpdated: currentMonthLabel() } : listing
  )))
  const after = getListing(entry.listingId)
  recordChange(before, after, note, entry.id)
  // Undoing an archive brings back any link problem it closed.
  if (entry.after.status === 'archived' && after.status !== 'archived') {
    linkFlags
      .filter((f) => f.listingId === after.id && f.resolution === 'archived')
      .forEach((f) => reopenFlag(f.id))
  }
  resolveFlagsAfterSave(after)
  return true
}
