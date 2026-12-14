import { useMemo, useState, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router"

import { authApi } from "../api/auth"
import { friendlyAuthError } from "../auth/errors"

function pickAccessToken(params: URLSearchParams): string {
  const direct = params.get("access_token")
  if (direct) return direct
  const hash = window.location.hash.replace(/^#/, "")
  if (!hash) return ""
  return new URLSearchParams(hash).get("access_token") ?? ""
}

export function ResetPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const accessToken = useMemo(() => pickAccessToken(params), [params])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (password !== confirm) {
      setError("Passwords do not match")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await authApi.reset(accessToken, password)
      navigate("/login", { replace: true })
    } catch (cause) {
      setError(friendlyAuthError(cause).message)
    } finally {
      setBusy(false)
    }
  }

  if (!accessToken) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <h1>Reset link invalid</h1>
          <p className="muted">This reset link is missing its token. Request a new one.</p>
          <Link to="/recover" className="primary link-button">
            Request a new link
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-shell">
      <form className="auth-card" onSubmit={onSubmit}>
        <h1>Choose a new password</h1>
        <label className="field">
          <span>New password</span>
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
        {error && <div className="error-banner" role="alert">{error}</div>}
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save password"}
        </button>
      </form>
    </div>
  )
}
