// Admin feedback check (client review, 2026-12-08). Confirms the changes made
// for the first admin review:
//   1. Listing editor: "Service types" wording, fixed lists for cost, format
//      and how often, old values shown as "no longer used" so staff can
//      untick them, internal notes, an optional reason saved with each
//      change, and a "Where this listing came from" panel in place of the
//      source checkboxes.
//   2. Undo still works and is counted in the origin panel.
//   3. Listings added by staff and from a submission record their origin.
//   4. Submissions: separate websites, address and areas served are shown,
//      carried into the draft listing, and used by the duplicate check.
//      Declining still works.
//   5. Public "Submit a service" form: one-service note, the new fields,
//      required-field checks and the confirmation.
//   6. Phones: no sideways scrolling in the editor or the public form.
//
// Usage: npm run dev, then  node scripts/check-admin-feedback.mjs
// (CHECK_BASE_URL overrides http://localhost:5173.) Exits non-zero on failure.
// It runs in a fresh browser, so it never touches your own prototype data.

import { chromium } from 'playwright'

const baseUrl = process.env.CHECK_BASE_URL || 'http://localhost:5173'
const admin = (hash) => `${baseUrl}/admin.html#${hash}`

let failures = 0
function check(name, ok, detail = '') {
  if (!ok) failures++
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
// Mock sign-in: the prototype keeps only an email in sessionStorage.
await context.addInitScript(() => {
  sessionStorage.setItem('engage-admin-session', JSON.stringify({ email: 'checker@example.org' }))
})
const page = await context.newPage()
const consoleErrors = []
page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()) })
page.on('pageerror', (err) => consoleErrors.push(err.message))

const text = (selector) => page.locator(selector).first().innerText()
const labelsIn = (legend) => page.locator('fieldset.admin-checkbox-group', { has: page.locator(`legend:text-is("${legend}")`) })
  .first().locator('label').allInnerTexts()

async function open(hash) {
  await page.goto(admin(hash))
  await page.waitForSelector('#admin-page-title')
}

// ── 1. Listing editor ────────────────────────────────────────────
console.log('\nListing editor')
await open('/listings/p-0248-fair-entry-program')

check('Categories are called "Service types"', await page.locator('legend', { hasText: /^Service types/ }).count() === 1)
const help = await page.locator('#field-serviceArea .submission-help-text').first().innerText()
check('Service type help text matches the public filter', /Service type filter/.test(help) && /added for you/.test(help), help)
check('No "no longer used" values among the service types',
  await page.locator('#field-serviceArea', { hasText: 'no longer used' }).count() === 0)

const cost = await labelsIn('Cost')
check('Cost offers Free and Paid only', cost.join('|') === 'Free|Paid', cost.join(', '))
const format = await labelsIn('How it’s offered')
check('How it’s offered lists In-person, Online, By phone, then the old Mail and Fax values',
  format.join('|') === 'In-person|Online|By phone|Mail (no longer used)|Fax (no longer used)', format.join(', '))
const cadence = await labelsIn('How often')
check('How often is the fixed list', ['Year-round', 'Seasonally', '24/7', 'Weekly', 'Biweekly', 'Monthly', 'Bimonthly'].every((v) => cadence.includes(v))
  && !cadence.some((v) => /^(Unknown|N\/A)$/.test(v)), cadence.join(', '))
check('"Where this information came from" checkboxes are gone', await page.locator('legend', { hasText: 'Where this information came from' }).count() === 0)
check('Internal notes field is present', await page.locator('#field-internalNotes').count() === 1)
check('Origin panel: original directory, not changed', (await text('.admin-origin p')) === 'Part of the original directory. Not changed since.')
check('Reason box hidden while nothing has changed', await page.locator('#change-reason').count() === 0)

// Untick Fax, add a note and a reason, save.
await page.locator('input[name=format][value=Fax]').click() // an old value leaves the list once unticked
check('Reason box appears once something changes', await page.locator('#change-reason').isVisible())
await page.fill('#field-internalNotes', 'Fax line closed, confirmed by phone.')
await page.fill('#change-reason', 'Fax no longer offered')
await page.getByRole('button', { name: 'Save changes' }).click()
await page.waitForSelector('.admin-banner')

check('Saved: Fax is gone from the list', !(await labelsIn('How it’s offered')).some((l) => l.startsWith('Fax')))
check('Saved: Mail is still shown as no longer used', (await labelsIn('How it’s offered')).includes('Mail (no longer used)'))
check('Saved: reason box cleared and hidden', await page.locator('#change-reason').count() === 0)
const historyText = await text('#change-history')
check('History lists the change with its reason', /Changed How it’s offered and Internal notes/.test(historyText) && /Fax no longer offered/.test(historyText))
check('Origin panel counts the change', /^Part of the original directory\. Changed once since, most recently /.test(await text('.admin-origin p')))

// Internal notes never reach the public detail view (the preview uses it).
await page.getByRole('button', { name: 'Preview the full listing' }).click()
const previewText = await page.locator('.detail-overlay').first().innerText()
check('Internal notes are not in the public detail preview', !previewText.includes('Fax line closed'))
await page.getByRole('button', { name: 'Close service details' }).first().click()

// Notes survive a reload (stored with the listing).
await page.reload()
await page.waitForSelector('#field-internalNotes')
check('Internal notes kept after reload', (await page.inputValue('#field-internalNotes')) === 'Fax line closed, confirmed by phone.')

// Ctrl/Cmd+S saves with a reason too.
await page.fill('#field-costDetails', 'Free to apply')
await page.fill('#change-reason', 'Added cost detail')
await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s')
await page.waitForSelector('.admin-banner')
check('Keyboard save records its reason', (await text('#change-history')).includes('Added cost detail'))

// ── 2. Undo ──────────────────────────────────────────────────────
console.log('\nUndo')
await page.getByRole('button', { name: 'Undo this change' }).first().click()
await page.getByRole('button', { name: 'Undo change' }).click()
await page.waitForTimeout(200)
check('Undo restores the cost details', (await page.inputValue('#field-costDetails')) !== 'Free to apply')
check('Origin panel counts the undo as a change', /Changed 3 times since/.test(await text('.admin-origin p')), await text('.admin-origin p'))

// A listing with Unknown cost and cadence shows them as old values.
await open('/listings/p-0081-seniors-tailored-fitness')
check('Unknown cost shows as no longer used', (await labelsIn('Cost')).includes('Unknown (no longer used)'))
check('Unknown cadence shows as no longer used', (await labelsIn('How often')).includes('Unknown (no longer used)'))

// ── 3. New listings record where they came from ──────────────────
console.log('\nNew listings')
await open('/listings/new')
check('New listing origin says added by staff', (await text('.admin-origin p')) === 'Will be marked as added by staff.')
await page.fill('#field-organization', 'Checker Society')
await page.fill('#field-programName', 'Checker Walking Club')
await page.fill('#field-shortDescription', 'A weekly walking group.')
await page.fill('#field-description', 'A weekly walking group for older adults.')
await page.locator('input[name=serviceArea]').first().check()
await page.fill('#change-reason', 'Phoned in by the organizer')
await page.getByRole('button', { name: 'Add as draft' }).click()
await page.waitForURL(/#\/listings\/p-\d+/)
await page.waitForSelector('.admin-origin p')
check('Staff listing: origin added by staff', (await text('.admin-origin p')) === 'Added by staff. Not changed since.', await text('.admin-origin p'))
check('Staff listing: reason saved with "Listing added"', (await text('#change-history')).includes('Phoned in by the organizer'))

// ── 4. Submissions ───────────────────────────────────────────────
console.log('\nSubmissions')
await open('/submissions/sub-0006')
const details = await text('.admin-details')
check('Submission shows both websites, address and area',
  /Organization website\s+https:\/\/example\.org\/bowness-tech-circle/.test(details)
  && /Service web page\s+https:\/\/example\.org\/bowness-tech-circle\/drop-in/.test(details)
  && /Address\s+Bowness Community Hall/.test(details)
  && /Areas of Calgary served\s+Northwest/.test(details))

await page.getByRole('link', { name: 'Create draft listing' }).or(page.getByRole('button', { name: 'Create draft listing' })).first().click()
await page.waitForSelector('#field-orgWebsite')
check('Draft gets the organization website', (await page.inputValue('#field-orgWebsite')) === 'https://example.org/bowness-tech-circle')
check('Draft gets the service web page', (await page.inputValue('#field-programWebsite')) === 'https://example.org/bowness-tech-circle/drop-in')
check('Draft gets the street and postal code',
  (await page.inputValue('#field-addressStreet')) === 'Bowness Community Hall, 7904 43 Ave NW' && (await page.inputValue('#field-addressPostal')) === 'T3B 4P9')
check('Draft gets the area served', (await page.locator('input[name=quadrant]:checked').evaluateAll((els) => els.map((e) => e.value))).join() === 'NW')
check('Draft banner says "pick the service types"', (await text('.admin-outcome--info')).includes('pick the service types'))
check('Draft origin says from a public submission', (await text('.admin-origin p')) === 'Will be marked as added from a public submission.')
await page.locator('input[name=serviceArea]').first().check()
await page.getByRole('button', { name: 'Add as draft' }).click()
await page.waitForURL(/#\/listings\/p-\d+/)
await page.waitForSelector('.admin-origin p')
check('Submission listing: origin from a public submission', (await text('.admin-origin p')) === 'Added from a public submission. Not changed since.')
check('Submission listing: history names the submitter', (await text('#change-history')).includes('Added from a submission by Priya Nair.'))
await open('/submissions/sub-0006')
check('Submission marked as added', (await text('.admin-status')).includes('Added'))

// Duplicate check uses either website (Finding Balance is already listed).
await open('/submissions/sub-0005')
check('Duplicate check matches on website', /same website/.test(await page.locator('.admin-duplicate-list').first().innerText()))

// Empty websites read "Not given", not a blank link.
await open('/submissions/sub-0004')
const sub4 = await text('.admin-details')
check('Missing websites read "Not given"', /Organization website\s+Not given/.test(sub4) && /Service web page\s+Not given/.test(sub4))

// Declining still works.
await page.getByRole('button', { name: 'Decline' }).click()
await page.fill('#decline-reason', 'Outside Calgary')
await page.getByRole('button', { name: 'Decline submission' }).click()
await page.waitForTimeout(200)
check('Decline still works', (await page.locator('main').innerText()).includes('Declined on'))

// ── 5. Public form ───────────────────────────────────────────────
console.log('\nPublic submit form')
await page.goto(baseUrl)
await page.getByRole('button', { name: 'Submit a service' }).first().click()
await page.waitForSelector('#submission-title')
check('One-service note is shown', (await text('.submission-one-service')).startsWith('One service per form.'))
check('Old single website and locations fields are gone',
  await page.locator('#submission-website, #submission-locations').count() === 0)
check('Organization website and service page fields', await page.locator('#submission-org-website').count() === 1 && await page.locator('#submission-program-website').count() === 1)
check('Address field', await page.locator('#submission-address').count() === 1)
const areas = await page.locator('.submission-checkboxes label').allInnerTexts()
check('Area checkboxes match the directory', areas.join('|') === 'City-wide|Northwest|Northeast|Southwest|Southeast|Central Calgary', areas.join(', '))
const legend = page.locator('.submission-checkboxes legend')
check('Areas group has a legend for screen readers', (await legend.innerText()) === 'Areas of Calgary served')

await page.getByRole('button', { name: 'Send request for review' }).click()
check('Required fields still block an empty form', await page.locator('.submission-confirmation').count() === 0)
await page.fill('#submission-organization', 'Checker Society')
await page.fill('#submission-program', 'Walking Club')
await page.selectOption('#submission-service-type', 'Stay Healthy')
await page.fill('#submission-org-website', 'https://example.org')
await page.locator('.submission-checkboxes input[value=NW]').check()
await page.fill('#submission-description', 'A weekly walking group.')
await page.selectOption('#submission-relationship', { index: 1 })
await page.fill('#submission-email', 'someone@example.org')
await page.locator('input[name=confirmation]').check()
await page.locator('#mock-captcha').check()
await page.getByRole('button', { name: 'Send request for review' }).click()
check('Filled form reaches the confirmation', await page.locator('.submission-confirmation').isVisible())

// ── 6. Phones ────────────────────────────────────────────────────
console.log('\nPhones (375 px)')
await page.setViewportSize({ width: 375, height: 812 })
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

await page.goto(baseUrl)
await page.getByRole('button', { name: 'Submit a service' }).first().click()
await page.waitForSelector('#submission-title')
const panelOverflow = await page.locator('.submission-panel').evaluate((el) => el.scrollWidth - el.clientWidth)
check('Public form: no sideways scrolling', panelOverflow <= 0 && (await overflow()) <= 0, `panel ${panelOverflow}px`)
const selectWidth = await page.locator('#submission-service-type').evaluate((el) => el.getBoundingClientRect().width)
const fieldWidth = await page.locator('#submission-description').evaluate((el) => el.getBoundingClientRect().width)
check('Public form: service type select is full width on phones', Math.abs(selectWidth - fieldWidth) < 2, `${selectWidth} vs ${fieldWidth}`)

await open('/listings/p-0248-fair-entry-program')
await page.fill('#field-costDetails', 'Phone check')
check('Editor: no sideways scrolling with the reason box open', (await overflow()) <= 0, `${await overflow()}px`)
const bar = await page.locator('.admin-editor-actions').boundingBox()
const reason = await page.locator('#change-reason').boundingBox()
check('Editor: reason box fits inside the save bar', reason.x >= bar.x && reason.x + reason.width <= bar.x + bar.width + 1)
check('Editor: save bar takes under half the screen', bar.height < 812 / 2, `${Math.round(bar.height)}px`)

check('No console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))

await browser.close()
console.log(failures ? `\n${failures} check(s) failed.` : '\nAll checks passed.')
process.exit(failures ? 1 : 0)
