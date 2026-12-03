import { useLinkFlags, useSubmissions } from './store.js'


const NAV = [
  { section: 'listings', label: 'Listings' },
  { section: 'submissions', label: 'Submissions' },
  { section: 'link-checks', label: 'Link checks' },
]

export default function AdminHeader({ email, section, onSignOut }) {
  const counts = {
    submissions: useSubmissions().filter((sub) => sub.status === 'new').length,
    'link-checks': useLinkFlags().filter((flag) => flag.status === 'open').length,
  }
  return (
    <header className="site-header admin-header" role="banner">
      <div className="admin-container admin-header-inner">
        <a href="#/listings" className="admin-brand">
          <img src={`${import.meta.env.BASE_URL}engage-logo.svg`} alt="EngAGE" className="admin-logo" />
          <span className="admin-brand-label">Admin</span>
        </a>

        <nav className="admin-nav" aria-label="Admin">
          {NAV.map((item) => (
            <a
              key={item.section}
              href={`#/${item.section}`}
              className="admin-nav-link"
              aria-current={section === item.section ? 'page' : undefined}
            >
              {item.label}
              {counts[item.section] > 0 && (
                <span className="admin-nav-count">
                  {counts[item.section]}
                  <span className="sr-only">{item.section === 'submissions' ? ' new' : ' to review'}</span>
                </span>
              )}
            </a>
          ))}
          <a href={import.meta.env.BASE_URL} className="admin-nav-link" target="_blank" rel="noreferrer">
            View public site<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </nav>

        <div className="admin-account">
          <span className="admin-account-email">{email}</span>
          <button type="button" className="submission-secondary-btn admin-btn-sm" onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </header>
  )
}
