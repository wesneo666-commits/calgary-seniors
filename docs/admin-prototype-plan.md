# EngAGE admin prototype plan

Branch: `feat/admin-prototype`, started from `master`. The public directory is
not changed by this work.

## What it is

A clickable prototype of the staff side of EngAGE, where Calgary Seniors staff
sign in and manage directory listings and the "Submit a service" requests. It
works the same way the public prototype does: front end only, no server, no
real accounts. It exists so the client can try the workflow and react to it
before anyone builds the real thing.

## How it's built

- **Separate page.** The admin side lives at `/admin.html` with its own entry
  point (`src/admin/`). The public app's code is not touched, and none of the
  admin code ships in the public page's JavaScript.
- **Same design system.** It imports the public stylesheet for tokens, type,
  buttons, form fields and badges, and adds a small `admin.css` for layout.
  Service types use the same colour badges as the public site.
- **Built for staff, not the public.** The public site's large text and
  senior-focused rules don't apply here. The admin uses 15px text, tighter
  spacing and smaller controls so staff can scan and edit quickly. It still
  meets basic accessibility: contrast, visible focus, labels and keyboard use.
- **Mock sign-in.** Any email and password are accepted. Nothing is checked or
  stored except the email, so the header can show who is signed in.
- **Data saved in the browser.** On first visit, the 685 listings are copied
  from `src/data/programs.json` into the browser's storage. Edits stay in that
  browser only. A "Reset demo data" button restores the original list.
- **Hash routes** (`#/listings`, `#/listings/<id>`, `#/submissions`) so links
  and the back button work on static hosting with no server setup.

## Phases

1. **Shell and listings** (done)
   Sign-in page, header with the EngAGE logo and colour strip, navigation,
   sign out, and a listings table with search (name, organization, phone,
   email, website, address), service type and status filters, sorting by
   name or last update, and pages of 50.
2. **Edit a listing** (done)
   A form for every field, grouped the way the detail page groups them.
   Save, cancel, publish/unpublish and archive. "Last updated" is set on save.
   A preview of how the listing will look to the public. The address is split
   into street, city, province and postal code. ⌘S / Ctrl+S saves.
3. **Add a listing** (done)
   The same form, starting empty. New listings start as drafts unless staff
   choose Published. The public site in this prototype reads the original data
   file, so it doesn't show listings added here until the real backend exists.
4. **Review submissions** (done)
   A queue of sample requests from the public form, newest first, with a count
   of new ones in the header. Staff open one to see what was sent and who sent
   it, then either create a draft listing with the details filled in or
   decline it with a reason for staff. A submission that matches an existing
   listing's organization, name or website is flagged as a possible
   duplicate. The submitter's own contact details are never copied into the
   listing. The public form doesn't send anything yet, so nothing is emailed.
5. **Link checks** (done)
   Results from the nightly link-check job, shown as a review queue with a
   count in the header. Each night the job checks about 15% of listings, so
   every listing is checked about once a week. A link that fails is checked
   again every night, and only shows up here after failing two nights in a
   row, so short outages clear themselves. It checks websites and email
   domains. Phone numbers can't be checked automatically.
   For each problem, staff see what failed, what it usually means, the
   nightly history, other ways to reach the organization, and follow-up
   notes. They close it one of four ways: it's working now, update the
   listing (saving a new link closes it automatically), the service has
   closed (archives the listing), or keep the link as it is. Listings with an
   open problem are tagged in the table and show a warning in the editor.
   The prototype uses sample results; the job isn't built.
6. **Change history** (done)
   Each listing's editor has a Change history section, newest first: what
   changed, who changed it and when, with the old and new values side by
   side. Changes made from elsewhere say why, such as "Archived after a link
   check" or "Added from a submission". Staff can undo a change as long as
   nobody has edited those fields since. The undo is saved in the history
   too. In the real backend the server writes these entries on every save.
7. **Overview page** (on hold)
   Counts of published, draft and archived listings, pending submissions, and
   a "needs attention" list: listings not checked in 6 months, missing
   contact details, and addresses that need tidying.
8. **Check and polish**
   Keyboard use, screen reader labels, browser zoom to 200%, and phone width.

## Not in the prototype

These belong to the real build and are listed so the client sees where the
prototype stops:

- Real accounts, passwords, password reset and user roles
- Saving to a database, so every staff member sees the same data
- A history of who changed what
- Emailing people who submitted a service

## Questions for the client

- Who needs to sign in, and do some staff need fewer permissions than others?
- Should edits go live right away, or does someone approve them first?
- When a listing is removed, should it be archived (recoverable) or deleted?
- How often should listings be checked, and should the system flag old ones?
