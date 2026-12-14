import { useState, type FormEvent } from "react"
import { Link } from "react-router"

import { authApi } from "../api/auth"
import { friendlyAuthError, type FriendlyError } from "../auth/errors"

export function RegisterPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<FriendlyError | null>(null)
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (password !== confirm) {
      setError({ message: "Passwords do not match" })
      return
    }
    if (password.length < 8) {
      setError({ message: "Password must be at least 8 characters" })
      return
    }
    setBusy(true)
    setError(null)
    try {
      await authApi.register(email.trim(), password)
      setDone(true)
    } catch (cause) {
      setError(friendlyAuthError(cause))
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <h1>Check your email</h1>
          <p className="muted">
            We sent a confirmation link to <strong>{email}</strong>. Open it to activate your account,
            then sign in.
          </p>
          <Link to="/login" className="primary link-button">
            Back to sign in
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Create an account</h1>
        <p className="muted">Email and password. You'll confirm your email once.</p>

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
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Confirm password</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>

        {error && (
          <div className="error-banner" role="alert">
            <p>{error.message}</p>
            {error.action === "login" && (
              <div className="auth-links">
                <Link to="/login">Sign in</Link>
                <Link to="/recover">Reset password</Link>
              </div>
            )}
          </div>
        )}

        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Creating…" : "Create account"}
        </button>

        <div className="auth-links">
          <Link to="/login">Already have an account?</Link>
        </div>
      </form>
    </div>
  )
}
