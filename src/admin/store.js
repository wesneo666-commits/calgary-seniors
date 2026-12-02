// Prototype data store. Listings start as a copy of the public dataset and
// live in this browser's localStorage, so edits survive a reload but are not
// shared with anyone else. Storage can be blocked (private windows), so every
// read and write is guarded and the app still works for the current visit.
import { useSyncExternalStore } from 'react'
import seedPrograms from '../data/programs.json'

const LISTINGS_KEY = 'engage-admin-listings-v1'

function seedListings() {
  return seedPrograms.map((program) => ({ ...program, status: 'published' }))
}

function readStored() {
  try {
    const raw = localStorage.getItem(LISTINGS_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeStored(value) {
  try {
    localStorage.setItem(LISTINGS_KEY, JSON.stringify(value))
  } catch {
    // Storage unavailable: changes last until the page is closed.
  }
}

let listings = readStored() ?? seedListings()
const listeners = new Set()

function setListings(next) {
  listings = next
  writeStored(next)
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

export function updateListing(id, changes) {
  setListings(listings.map((listing) => (listing.id === id ? { ...listing, ...changes } : listing)))
}

export function resetDemoData() {
  try { localStorage.removeItem(LISTINGS_KEY) } catch { /* ignore */ }
  setListings(seedListings())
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
