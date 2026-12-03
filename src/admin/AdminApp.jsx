import { useCallback, useEffect, useRef, useState } from 'react'
import { readSession, writeSession } from './store.js'
import SignIn from './SignIn.jsx'
import AdminHeader from './AdminHeader.jsx'
import ListingsPage from './ListingsPage.jsx'
import ListingEditor from './ListingEditor.jsx'
import ConfirmDialog from './ConfirmDialog.jsx'
import { SubmissionDetail, SubmissionsQueue } from './SubmissionsPage.jsx'
import { LinkCheckDetail, LinkChecksQueue } from './LinkChecksPage.jsx'

// Hash routes keep the prototype working on static hosting:
// #/listings?q=…&type=…&status=…&page=…, #/listings/<id>, #/listings/new?from=<submission>,
// #/submissions?status=…, #/submissions/<id>, #/link-checks?view=…, #/link-checks/<id>
export function parseHash(hash = window.location.hash) {
  const [path, query = ''] = hash.replace(/^#\/?/, '').split('?')
  const [section, id] = path.split('/')
  return {
    section: section || 'listings',
    id: id ? decodeURIComponent(id) : null,
    params: new URLSearchParams(query),
  }
}

const PAGE_TITLES = { listings: 'Listings', submissions: 'Submissions', 'link-checks': 'Link checks' }

export default function AdminApp() {
  const [session, setSession] = useState(readSession)
  const [route, setRoute] = useState(parseHash)
  const [pendingLeave, setPendingLeave] = useState(null)

  // The editor reports unsaved changes here, so every way out of it
  // (header links, browser Back, sign out) can stop and ask first.
  const dirtyRef = useRef(false)
  const setDirty = useCallback((dirty) => { dirtyRef.current = dirty }, [])
  const currentHash = useRef(window.location.hash)

  useEffect(() => {
    // In-app links are caught before they navigate, so a cancelled click
    // leaves no stray history entry behind.
    function onClick(event) {
      const link = event.target.closest?.('a[href^="#/"]')
      if (!link || !dirtyRef.current || event.defaultPrevented) return
      const next = link.getAttribute('href')
      if (next === window.location.hash) return
      event.preventDefault()
      setPendingLeave({ type: 'route', hash: next })
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [])

  useEffect(() => {
    // Browser Back/Forward can't be cancelled before it happens: put the
    // address back without adding history, then ask.
    function onHashChange() {
      const next = window.location.hash
      if (dirtyRef.current) {
        window.history.replaceState(null, '', currentHash.current || '#/listings')
        setPendingLeave({ type: 'route', hash: next })
        return
      }
      currentHash.current = next
      setRoute(parseHash(next))
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // Each page change moves focus to the page heading so screen reader and
  // keyboard users land at the top of the new content.
  useEffect(() => {
    document.getElementById('admin-page-title')?.focus()
  }, [route.section, route.id, session])

  useEffect(() => {
    if (!session) document.title = 'Sign in · EngAGE Admin'
    else if (!route.id) document.title = `${PAGE_TITLES[route.section] ?? 'Listings'} · EngAGE Admin`
    // The editor sets its own title from the listing name.
  }, [route.section, route.id, session])

  function signIn(email) {
    const next = { email }
    writeSession(next)
    setSession(next)
  }

  function signOut() {
    if (dirtyRef.current) {
      setPendingLeave({ type: 'signout' })
      return
    }
    writeSession(null)
    setSession(null)
    window.location.hash = ''
  }

  function discardAndLeave() {
    const leave = pendingLeave
    dirtyRef.current = false
    setPendingLeave(null)
    if (leave.type === 'signout') signOut()
    else window.location.hash = leave.hash
  }

  if (!session) return <SignIn onSignIn={signIn} />

  let page
  if (route.section === 'listings' && route.id) {
    page = <ListingEditor id={route.id} params={route.params} onDirtyChange={setDirty} />
  } else if (route.section === 'submissions' && route.id) {
    page = <SubmissionDetail id={route.id} />
  } else if (route.section === 'submissions') {
    page = <SubmissionsQueue params={route.params} />
  } else if (route.section === 'link-checks' && route.id) {
    page = <LinkCheckDetail id={route.id} />
  } else if (route.section === 'link-checks') {
    page = <LinkChecksQueue params={route.params} />
  } else {
    page = <ListingsPage params={route.params} />
  }

  return (
    <div className="admin">
      <a className="skip-link" href="#admin-main">Skip to main content</a>
      <AdminHeader email={session.email} section={route.section} onSignOut={signOut} />
      <main id="admin-main" className="admin-main">
        <div className="admin-container">{page}</div>
      </main>

      {pendingLeave && (
        <ConfirmDialog
          title="You have unsaved changes"
          confirmLabel="Discard changes"
          cancelLabel="Keep editing"
          tone="danger"
          onConfirm={discardAndLeave}
          onCancel={() => setPendingLeave(null)}
        >
          <p>If you leave this listing now, the changes you made won’t be saved.</p>
        </ConfirmDialog>
      )}
    </div>
  )
}
