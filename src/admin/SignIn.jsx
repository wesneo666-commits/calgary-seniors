import { useState } from 'react'

export default function SignIn({ onSignIn }) {
  const [email, setEmail] = useState('')

  function handleSubmit(event) {
    event.preventDefault()
    onSignIn(email.trim())
  }

  return (
    <main className="admin-signin">
      <div className="admin-signin-card">
        <img src={`${import.meta.env.BASE_URL}engage-logo.svg`} alt="EngAGE: Calgary Directory for Aging Well" className="admin-signin-logo" />
        <h1 id="admin-page-title" tabIndex="-1">Staff sign in</h1>
        <p className="admin-signin-intro">Manage the services and listings in the EngAGE directory.</p>

        <p className="admin-prototype-note">
          <strong>Prototype:</strong> any email and password will work. Your password isn’t checked or saved.
        </p>

        <form className="admin-form" onSubmit={handleSubmit}>
          <div className="submission-field">
            <label htmlFor="signin-email">Email address</label>
            <input
              id="signin-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div className="submission-field">
            <label htmlFor="signin-password">Password</label>
            <input id="signin-password" type="password" autoComplete="current-password" required />
          </div>
          <button type="submit" className="submission-primary-btn admin-signin-btn">Sign in</button>
        </form>

        <a className="admin-signin-public" href={import.meta.env.BASE_URL}>Go to the public directory</a>
      </div>
    </main>
  )
}
