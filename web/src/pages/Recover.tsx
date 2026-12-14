import { useState, type FormEvent } from "react"
import { Link } from "react-router"

import { authApi } from "../api/auth"
import { friendlyAuthError } from "../auth/errors"

export function RecoverPage() {
  const [email, setEmail] = useState("")
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await authApi.recover(email.trim())
      setSent(true)
    } catch (cause) {
      setError(friendlyAuthError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Reset password</h1>
        {sent ? (
          <p className="muted">
            If <strong>{email}</strong> has an account, a reset link is on its way.
          </p>
        ) : (
          <>
            <p className="muted">Enter your email and we'll send a reset link.</p>
            <label className="field">
              <span>Email</span>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {error && <div className="error-banner" role="alert">{error}</div>}
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </>
        )}
        <div className="auth-links">
          <Link to="/login">Back to sign in</Link>
        </div>
      </form>
    </div>
  )
}
