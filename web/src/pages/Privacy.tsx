import { Link } from "react-router"

export function PrivacyPage() {
  return (
    <div className="auth-shell">
      <div className="auth-card legal">
        <h1>Privacy</h1>
        <p className="muted">
          We store your email (through Supabase Auth), your chat messages, search runs and daily usage
          counters so you can revisit your history and so free quotas can be enforced.
        </p>
        <p className="muted">
          Sign-in sessions last up to 7 days and can be revoked by signing out. Chat history is kept
          until you delete a conversation (from the chat history) or ask us to delete your account.
          Usage counters are kept per day for quota enforcement.
        </p>
        <p className="muted">
          Market data is provided by CoinGecko. We do not sell your data. Contact the project owner to
          request deletion of your account and data.
        </p>
        <div className="auth-links">
          <Link to="/login">Back to sign in</Link>
          <Link to="/terms">Terms</Link>
        </div>
      </div>
    </div>
  )
}
