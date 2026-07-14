import "../index.css";
import "../App.css";
import { useState, useEffect } from "react";
import supabase from "../lib/supabase";

export default function Authentication() {
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState("");
    const [session, setSession] = useState(null);
    const [sentTo, setSentTo] = useState(null);
    const [submitError, setSubmitError] = useState("");

    // Check URL params on initial render
    const params = new URLSearchParams(window.location.search);
    const hasTokenHash = params.get("token_hash");

    const [verifying, setVerifying] = useState(!!hasTokenHash);
    const [authError, setAuthError] = useState(null);
    const [authSuccess, setAuthSuccess] = useState(false);

    useEffect(() => {
        // Check if we have token_hash in URL (magic link callback)
        const params = new URLSearchParams(window.location.search);
        const token_hash = params.get("token_hash");
        const type = params.get("type");

        if (token_hash) {
            // Verify the OTP token
            supabase.auth.verifyOtp({
                token_hash,
                type: type || "email",
            }).then(({ error }) => {
                if (error) {
                    setAuthError(error.message);
                } else {
                    setAuthSuccess(true);
                    // Clear URL params
                    window.history.replaceState({}, document.title, "/");
                }
                setVerifying(false);
            });
        }

        // Check for existing session
        supabase.auth.getSession().then(({ data: { session } }) => {
            setSession(session);
        });

        // Listen for auth changes
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
            setSession(session);
        });

        return () => subscription.unsubscribe();
    }, []);

    const handleLogin = async (event) => {
        event.preventDefault();
        setLoading(true);
        setSubmitError("");
        const { error } = await supabase.auth.signInWithOtp({
            email,
            options: {
                emailRedirectTo: window.location.origin,
            }
        });
        if (error) {
            setSubmitError(error.error_description || error.message);
        } else {
            setSentTo(email);
        }
        setLoading(false);
    };

    const handleLogout = async () => {
        await supabase.auth.signOut();
        setSession(null);
    };

    const returnToLogin = () => {
        setAuthError(null);
        window.history.replaceState({}, document.title, "/");
    };

    // Show verification state
    if (verifying) {
        return (
            <section className="settings-section">
                <div className="settings-section-header">
                    <span>SIGNING YOU IN</span>
                </div>
                <div className="settings-section-body">
                    <div className="page-loading">Confirming your sign-in link…</div>
                </div>
            </section>
        );
    }

    // Show auth error
    if (authError) {
        return (
            <section className="settings-section">
                <div className="settings-section-header">
                    <span>SIGN-IN FAILED</span>
                </div>
                <div className="settings-section-body">
                    <div className="page-error" style={{ marginBottom: 16 }}>{authError}</div>
                    <button type="button" className="btn-secondary" onClick={returnToLogin}>
                        Return to login
                    </button>
                </div>
            </section>
        );
    }

    // Show auth success (briefly before session loads)
    if (authSuccess && !session) {
        return (
            <section className="settings-section">
                <div className="settings-section-header">
                    <span>YOU&apos;RE IN</span>
                </div>
                <div className="settings-section-body">
                    <div className="page-loading">Loading your account…</div>
                </div>
            </section>
        );
    }

    // If user is logged in, show account screen
    if (session) {
        return (
            <section className="settings-section">
                <div className="settings-section-header">
                    <span>ACCOUNT</span>
                </div>
                <div className="settings-section-body">
                    <p className="text-muted" style={{ marginTop: 0 }}>
                        Signed in as <strong style={{ color: "var(--text)" }}>{session.user.email}</strong>
                    </p>
                    <button type="button" className="btn-secondary" onClick={handleLogout}>
                        Sign Out
                    </button>
                </div>
            </section>
        );
    }

    // Magic link was just requested — waiting for the user to check their inbox
    if (sentTo) {
        return (
            <section className="settings-section">
                <div className="settings-section-header">
                    <span>CHECK YOUR EMAIL</span>
                </div>
                <div className="settings-section-body">
                    <p className="text-muted" style={{ marginTop: 0 }}>
                        We sent a sign-in link to <strong style={{ color: "var(--text)" }}>{sentTo}</strong>. Open it on this device to finish logging in.
                    </p>
                    <button type="button" className="btn-secondary" onClick={() => setSentTo(null)}>
                        Use a different email
                    </button>
                </div>
            </section>
        );
    }

    // Show login form
    return (
        <section className="settings-section">
            <div className="settings-section-header">
                <span>LOGIN WITH YOUR EMAIL</span>
            </div>
            <div className="settings-section-body">
                <p className="text-muted" style={{ marginTop: 0 }}>We&apos;ll send you a sign-in link</p>
                <form onSubmit={handleLogin}>
                    <input
                        type="email"
                        className="text-input"
                        placeholder="you@example.com"
                        value={email}
                        required={true}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                    {submitError && <div className="page-error" style={{ marginBottom: 12 }}>{submitError}</div>}
                    <button type="submit" className="btn-primary" disabled={loading}>
                        {loading ? "Sending…" : "Send magic link"}
                    </button>
                </form>
            </div>
        </section>
    );
}
