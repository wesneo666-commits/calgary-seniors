// Sample results for the prototype, shaped like what the nightly link-check
// job would write. The listings are real, but these links were NOT actually
// checked: the problems are made up to show the review flow.
//
// How the job would work: each night it checks a slice of the directory
// (about 15%, so every listing is checked about once a week). A link that
// fails is checked again every night after that. It's only flagged here once
// it has failed two nights in a row, so a short outage clears itself.

const day = (date, time = '03:12') => `${date}T${time}:00-07:00`

function nightly(fromDate, count, result) {
  const start = new Date(`${fromDate}T12:00:00-07:00`)
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(start)
    d.setDate(d.getDate() + i)
    return { at: day(d.toISOString().slice(0, 10)), result }
  })
}

export const SAMPLE_LAST_RUN = {
  at: day('2026-12-03', '03:00'),
  finishedAt: day('2026-12-03', '03:18'),
  listingsChecked: 103,
  linksChecked: 241,
  recheckedLinks: 7,
  failed: 8,
  newlyFlagged: 1,
  nextRun: day('2026-12-04', '03:00'),
}

const SAMPLE_LINK_FLAGS = [
  {
    id: 'lc-0008',
    listingId: 'p-0326-moving-services',
    field: 'orgWebsite',
    url: 'https://www.fivestarseniors.com/',
    problem: 'timeout',
    history: [{ at: day('2026-11-24'), result: 'ok' }, ...nightly('2026-12-02', 2, 'timeout')],
    status: 'open',
    notes: [],
  },
  {
    id: 'lc-0007',
    listingId: 'p-0167-choir',
    field: 'orgWebsite',
    url: 'https://www.calgarymulticulturalchoir.ca/',
    problem: 'dns',
    history: [{ at: day('2026-11-15'), result: 'ok' }, ...nightly('2026-11-22', 12, 'dns')],
    status: 'open',
    notes: [
      { at: day('2026-11-28', '10:20'), by: 'j.lee@example.org', text: 'Called the number listed. No answer, left a voicemail asking if the choir still meets.' },
    ],
  },
  {
    id: 'lc-0006',
    listingId: 'p-0379-events',
    field: 'orgWebsite',
    url: 'https://www.hpa50.ca/',
    problem: 'redirect',
    redirectTo: 'https://domains-for-sale.example.com/hpa50.ca',
    history: [{ at: day('2026-11-19'), result: 'ok' }, ...nightly('2026-11-26', 8, 'redirect')],
    status: 'open',
    notes: [],
  },
  {
    id: 'lc-0005',
    listingId: 'p-0220-good-grief',
    field: 'programWebsite',
    url: 'https://caryacalgary.ca/program/good-grief/',
    problem: 'not-found',
    history: [{ at: day('2026-11-23'), result: 'ok' }, ...nightly('2026-11-30', 4, 'not-found')],
    status: 'open',
    notes: [],
  },
  {
    id: 'lc-0004',
    listingId: 'p-0061-community-living-access-programs',
    field: 'programWebsite',
    url: 'https://www.arbi.ca/programs-services/community-programs',
    problem: 'ssl',
    history: [{ at: day('2026-11-21'), result: 'ok' }, ...nightly('2026-11-28', 6, 'ssl')],
    status: 'open',
    notes: [],
  },
  {
    id: 'lc-0003',
    listingId: 'p-0114-interest-courses',
    field: 'email',
    url: 'culturalcentre.ca',
    problem: 'email-domain',
    history: [{ at: day('2026-11-25'), result: 'ok' }, ...nightly('2026-12-01', 3, 'email-domain')],
    status: 'open',
    notes: [],
  },
  {
    id: 'lc-0002',
    listingId: 'p-0008-navigation-and-support-centre-services',
    field: 'programWebsite',
    url: 'https://www.afccalgary.org/services/community-member-services/',
    problem: 'not-found',
    history: [{ at: day('2026-11-14'), result: 'ok' }, ...nightly('2026-11-21', 3, 'not-found')],
    status: 'resolved',
    resolution: 'updated',
    resolvedAt: day('2026-11-24', '09:05'),
    resolvedBy: 'j.lee@example.org',
    notes: [
      { at: day('2026-11-24', '09:05'), by: 'j.lee@example.org', text: 'The page moved. Updated the service website to the new address.' },
    ],
  },
  {
    id: 'lc-0001',
    listingId: 'p-0273-members-only-podiatrist-appointment',
    field: 'orgWebsite',
    url: 'https://members.yycseniors.com/',
    problem: 'server',
    history: [{ at: day('2026-11-12'), result: 'ok' }, ...nightly('2026-11-19', 2, 'server')],
    status: 'resolved',
    resolution: 'working',
    resolvedAt: day('2026-11-20', '14:30'),
    resolvedBy: 'j.lee@example.org',
    notes: [
      { at: day('2026-11-20', '14:30'), by: 'j.lee@example.org', text: 'Site loads fine today. Their office said the website was down for maintenance.' },
    ],
  },
]

export default SAMPLE_LINK_FLAGS
