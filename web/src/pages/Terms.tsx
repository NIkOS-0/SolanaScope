import { Link } from "react-router"

export function TermsPage() {
  return (
    <div className="auth-shell">
      <div className="auth-card legal">
        <h1>Terms of Use</h1>
        <p className="muted">
          SolanaScope is a research tool. It is provided as-is, without warranty, and is not financial
          advice. Market data may be delayed, incomplete or inaccurate; always verify before acting.
        </p>
        <p className="muted">
          You are responsible for the content you submit and for keeping access to your email account
          secure. We may rate-limit or suspend accounts that abuse the service.
        </p>
        <div className="auth-links">
          <Link to="/login">Back to sign in</Link>
          <Link to="/privacy">Privacy</Link>
        </div>
      </div>
    </div>
  )
}
