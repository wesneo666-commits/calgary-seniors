// Helpers for reviewing submissions from the public "Submit a service" form.
import { blankListing } from './store.js'
import { composeAddress, parseAddress } from './address.js'

export const SUBMISSION_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'added', label: 'Added' },
  { value: 'declined', label: 'Declined' },
]

export function formatReceived(iso, withTime = false) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const day = date.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })
  if (!withTime) return day
  return `${day}, ${date.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}`
}

const QUADRANT_WORDS = [
  ['City-wide', /\bcity[- ]?wide\b/i],
  ['NW', /\b(north ?west|NW)\b/i],
  ['NE', /\b(north ?east|NE)\b/i],
  ['SW', /\b(south ?west|SW)\b/i],
  ['SE', /\b(south ?east|SE)\b/i],
  ['Central', /\b(central|downtown|beltline)\b/i],
]

// A draft listing with what the submission gives us. The public form asks
// for less than a listing needs, so staff fill in the rest. The submitter's
// own email and phone stay out of the listing: they may be a family member,
// not the service.
export function listingFromSubmission(submission) {
  const locations = submission.locationsServed?.trim() ?? ''
  const addressParts = parseAddress(locations)
  const description = submission.description.trim()
  const firstSentence = /^.*?[.!?](?=\s|$)/.exec(description)?.[0] ?? description
  const quadrant = QUADRANT_WORDS.filter(([, re]) => re.test(locations)).map(([value]) => value)
  return {
    ...blankListing(),
    organization: submission.organization.trim(),
    programName: submission.programName.trim(),
    shortDescription: firstSentence,
    description,
    programWebsite: submission.website?.trim() ?? '',
    quadrant: quadrant.includes('City-wide') ? ['City-wide'] : quadrant,
    address: composeAddress(addressParts),
    addressParts,
  }
}

const normalize = (text = '') => text.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim()

function hostOf(url = '') {
  try {
    return new URL(url.trim()).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

// Listings that may already cover this submission: same organization, same
// service name, or the same website.
export function findPossibleDuplicates(submission, listings) {
  const org = normalize(submission.organization)
  const name = normalize(submission.programName)
  const host = hostOf(submission.website)
  const matches = []
  for (const listing of listings) {
    if (listing.id === submission.listingId) continue
    const reasons = []
    if (name && normalize(listing.programName) === name) reasons.push('same service name')
    if (org && normalize(listing.organization) === org) reasons.push('same organization')
    if (host && [listing.orgWebsite, listing.programWebsite].some((url) => hostOf(url) === host)) reasons.push('same website')
    if (reasons.length) matches.push({ listing, reasons })
  }
  // Strongest matches first.
  return matches.sort((a, b) => b.reasons.length - a.reasons.length).slice(0, 5)
}
