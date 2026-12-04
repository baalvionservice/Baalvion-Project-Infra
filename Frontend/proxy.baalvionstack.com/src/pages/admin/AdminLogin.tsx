import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { authClient } from "@/lib/authClient";
import { SEOHead } from "@/components/SEOHead";
import "./admin-login.css";

const SECTIONS = ["Overview", "Sales & Profit", "Customers", "Audit Logs"];

/** Staff sign-in for /admin, styled like the Baalvion admin console. No sign-up here. */
export default function AdminLogin() {
  const { loginWithTokens } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const tokens = await authClient.login(email.trim(), password);
      if (!tokens.user.email) throw new Error("This account needs a sign-in step that this page does not support.");
      loginWithTokens(tokens);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed. Please try again.");
      setBusy(false);
    }
  };

  return (
    <div className="al-stage">
      <SEOHead title="Admin Sign In" description="Staff sign-in for the Baalvion Proxy admin panel." />
      <header className="al-masthead">
        <span className="al-mark">B</span>
        <span className="al-brand">
          <strong>Baalvion</strong>
          <small>Industries · Pvt. Ltd.</small>
        </span>
      </header>

      <div className="al-shell">
        <aside className="al-rail">
          <span className="al-eyebrow al-eyebrow--red"><i /> Admin terminal</span>
          <h2>The control plane for <em>Baalvion Proxy</em></h2>
          <span className="al-divider" />
          <p>Sales, customers and activity for proxy.baalvionstack.com, behind your Baalvion identity.</p>
          <div className="al-chips">
            {SECTIONS.map((s) => <span key={s}>{s}</span>)}
          </div>
        </aside>

        <main className="al-main">
          <div className="al-card">
            <div className="al-row">
              <span className="al-eyebrow"><i /> Secure sign-in</span>
              <span className="al-eyebrow al-eyebrow--muted"><ShieldCheck size={14} /> Staff only</span>
            </div>
            <h1>Sign in to Proxy Admin</h1>
            <p className="al-sub">Access is limited to platform administrators.</p>

            {/* method=post so a submit before scripts load never puts the password in the URL. */}
            <form method="post" onSubmit={submit} noValidate>
              <label htmlFor="al-email">Work email</label>
              <div className="al-input">
                <Mail size={16} />
                <input id="al-email" type="email" autoComplete="email" placeholder="you@baalvion.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>

              <div className="al-row">
                <label htmlFor="al-password">Password</label>
                <Link to="/forgot-password" className="al-link">Forgot password?</Link>
              </div>
              <div className="al-input">
                <Lock size={16} />
                <input id="al-password" type={show ? "text" : "password"} autoComplete="current-password" placeholder="••••••••••••" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"}>
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {error && <p className="al-error" role="alert">{error}</p>}

              <button type="submit" className="al-submit" disabled={busy}>
                {busy ? "Authenticating" : <>Sign in <ArrowRight size={16} /></>}
              </button>
            </form>

            <div className="al-trust">
              <span>Encrypted session</span>
              <span>Baalvion identity</span>
            </div>
          </div>
        </main>
      </div>

      <footer className="al-footer">Baalvion Industries Private Limited · © {new Date().getFullYear()}</footer>
    </div>
  );
}
