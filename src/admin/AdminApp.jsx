import { useEffect, useState } from 'react'
import { readSession, writeSession } from './store.js'
import SignIn from './SignIn.jsx'
import AdminHeader from './AdminHeader.jsx'
import ListingsPage from './ListingsPage.jsx'
import ListingPlaceholder from './ListingPlaceholder.jsx'

// Hash routes keep the prototype working on static hosting:
// #/listings, #/listings/<id>, #/submissions
function parseHash() {
  const [section, id] = window.location.hash.replace(/^#\/?/, '').split('/')
  return { section: section || 'listings', id: id ? decodeURIComponent(id) : null }
}

export default function AdminApp() {
  const [session, setSession] = useState(readSession)
  const [route, setRoute] = useState(parseHash)

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  // Each page change moves focus to the page heading so screen reader and
  // keyboard users land at the top of the new content.
  useEffect(() => {
    document.getElementById('admin-page-title')?.focus()
  }, [route.section, route.id, session])

  function signIn(email) {
    const next = { email }
    writeSession(next)
    setSession(next)
  }

  function signOut() {
    writeSession(null)
    setSession(null)
    window.location.hash = ''
  }

  if (!session) return <SignIn onSignIn={signIn} />

  let page
  if (route.section === 'listings' && route.id) page = <ListingPlaceholder id={route.id} />
  else if (route.section === 'submissions') page = <ComingSoon title="Submissions" phase={4} />
  else page = <ListingsPage />

  return (
    <div className="admin">
      <a className="skip-link" href="#admin-main">Skip to main content</a>
      <AdminHeader email={session.email} section={route.section} onSignOut={signOut} />
      <main id="admin-main" className="admin-main">
        <div className="admin-container">{page}</div>
      </main>
    </div>
  )
}

function ComingSoon({ title, phase }) {
  return (
    <section className="admin-panel">
      <h1 id="admin-page-title" tabIndex="-1">{title}</h1>
      <p>This part of the prototype is planned for phase {phase}.</p>
    </section>
  )
}
