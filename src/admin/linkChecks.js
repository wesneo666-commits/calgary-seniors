// Wording for the link-check review screens.

// What each failure means, and what to try before changing anything.
export const PROBLEMS = {
  'not-found': {
    label: 'Page not found (404)',
    meaning: 'The website is up, but this page no longer exists. The page has often just moved.',
    advice: 'Open the organization’s home page and look for the service. If you find it, update the link.',
  },
  dns: {
    label: 'Website address no longer exists',
    meaning: 'The domain name doesn’t point anywhere. This usually means the organization let it expire or closed.',
    advice: 'Search for the organization by name and try the phone number. If they’re still running, ask for their new website.',
  },
  redirect: {
    label: 'Goes to a different website',
    meaning: 'The address now sends people somewhere else. A “domain for sale” page usually means the organization gave it up.',
    advice: 'Open the link and see where it lands. If it isn’t the organization, remove or replace the link.',
  },
  timeout: {
    label: 'No response',
    meaning: 'The website didn’t answer in time. This is often a short outage.',
    advice: 'Open the link yourself. If it loads, mark it as working. If not, give it a day or two before acting.',
  },
  server: {
    label: 'Website error (500)',
    meaning: 'The website is having a problem of its own. Often temporary.',
    advice: 'Open the link yourself. If it loads, mark it as working.',
  },
  ssl: {
    label: 'Security certificate problem',
    meaning: 'Browsers show a “not secure” warning, so most people won’t get past it. The certificate has likely expired.',
    advice: 'Open the link. If the warning shows, let the organization know. Keep the link if the site is otherwise fine.',
  },
  'email-domain': {
    label: 'Email address can’t receive mail',
    meaning: 'The email domain has no mail server, so messages to this address will bounce.',
    advice: 'Call the organization to ask for a current email address, then update the listing.',
  },
}

export const FIELD_LABELS = {
  orgWebsite: 'Organization website',
  programWebsite: 'Service website',
  email: 'Email',
}

export const RESOLUTIONS = {
  updated: 'Listing updated',
  working: 'Working again',
  archived: 'Service closed, listing archived',
  kept: 'Kept as is',
}

export function formatDate(iso, withTime = false) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const day = date.toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric' })
  return withTime ? `${day}, ${date.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}` : day
}

// Failures in a row at the end of the history, and when they started.
export function failureStreak(flag) {
  let count = 0
  for (let i = flag.history.length - 1; i >= 0 && flag.history[i].result !== 'ok'; i--) count++
  const first = flag.history[flag.history.length - count]
  const last = flag.history[flag.history.length - 1]
  return { count, since: first?.at, lastChecked: last?.at }
}

export function streakText(flag) {
  const { count, since } = failureStreak(flag)
  if (!count) return 'Passed its last check'
  return `Failed ${count} ${count === 1 ? 'night' : 'nights'} in a row, since ${formatDate(since)}`
}
