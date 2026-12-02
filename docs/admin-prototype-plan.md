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
- **Mock sign-in.** Any email and password are accepted. Nothing is checked or
  stored except the email, so the header can show who is signed in.
- **Data saved in the browser.** On first visit, the 685 listings are copied
  from `src/data/programs.json` into the browser's storage. Edits stay in that
  browser only. A "Reset demo data" button restores the original list.
- **Hash routes** (`#/listings`, `#/listings/<id>`, `#/submissions`) so links
  and the back button work on static hosting with no server setup.

## Phases

1. **Shell and listings** (started)
   Sign-in page, header with the EngAGE logo and colour strip, navigation,
   sign out, and a listings table with search, service type and status
   filters, and pages of 25.
2. **Edit a listing**
   A form for every field, grouped the way the detail page groups them.
   Save, cancel, publish/unpublish and archive. "Last updated" is set on save.
   A preview of how the listing will look to the public.
3. **Add a listing**
   The same form, starting empty. New listings start as drafts.
4. **Review submissions**
   A queue of sample requests from the public form. Staff can open one, turn it
   into a draft listing with the fields filled in, or decline it with a note.
5. **Overview page**
   Counts of published, draft and archived listings, pending submissions, and
   listings not updated in the past 6 months.
6. **Check and polish**
   Keyboard use, screen reader labels, 26px text size, phone width, and the
   High Contrast setting.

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
