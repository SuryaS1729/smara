import { Loader2, X } from "lucide-react";
import React, { useState } from "react";
import { ModalSheet } from "../components/ModalSheet";
import { authClient } from "../lib/auth-client";

function AppleLogo() {
  return (
    <svg width={18} height={21} viewBox="0 0 170 170" fill="none" aria-hidden="true">
      <path
        d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.13-1.9-14.34-6.08-3.69-3.03-7.61-7.82-11.77-14.37-5.93-9.36-10.72-20.17-14.37-32.43-3.66-12.27-5.49-23.95-5.49-35.04 0-13.09 3.28-24.06 9.83-32.91 6.55-8.85 14.76-13.42 24.64-13.71 4.82 0 10.48 1.56 16.99 4.69 6.51 3.13 10.69 4.72 12.55 4.78 1.37 0 5.93-1.84 13.68-5.52 7.75-3.68 14.3-5.21 19.66-4.58 14.54 1.17 25.47 6.91 32.79 17.22-13.01 7.89-19.44 18.92-19.3 33.1.14 11.03 4.12 20.22 11.95 27.56 3.55 3.37 7.66 5.97 12.33 7.8-.99 2.91-2.06 5.71-3.19 8.4zM119.22 31.01c0 8.64-3.16 16.71-9.47 24.19-7.61 8.88-16.82 14.01-26.82 13.21-.13-1.05-.21-2.16-.21-3.32 0-8.29 3.62-17.16 10.85-25.33 3.45-3.95 7.84-7.24 13.17-9.87 5.32-2.62 10.35-4.07 15.08-4.34.18 1.85.26 3.67.26 5.46z"
        fill="#000000"
      />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

export function SignInPage() {
  const [loadingProvider, setLoadingProvider] = useState<"google" | "apple" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [legalSheet, setLegalSheet] = useState<"privacy" | "terms" | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoadingProvider("google");
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}/`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in with Google.");
      setLoadingProvider(null);
    }
  };

  const handleAppleSignIn = () => {
    setError("Apple sign-in is coming soon — please continue with Google for now.");
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f7f7f7",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "36px 24px 28px",
      }}
    >
      {/* Top Brand Wordmark */}
      <div style={{ paddingTop: 8 }}>
        <span
          style={{
            fontFamily: "var(--font-brand)",
            fontSize: 30,
            color: "#1f1f1f",
            letterSpacing: "-0.02em",
          }}
        >
          smara
        </span>
      </div>

      {/* Centerpiece */}
      <main
        className="smara-fade-up"
        style={{
          width: "100%",
          maxWidth: 380,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          margin: "24px 0",
        }}
      >
        <img
          src="/images/elephant-mascot.png"
          alt="Smara elephant mascot"
          style={{
            width: 210,
            height: 210,
            objectFit: "contain",
            marginBottom: 34,
          }}
        />

        {/* Pagination Dots */}
        <div
          aria-hidden="true"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 7,
            marginBottom: 24,
          }}
        >
          <span style={{ width: 6, height: 6, borderRadius: 3, background: "#d5d5d5" }} />
          <span style={{ width: 6, height: 6, borderRadius: 3, background: "#d5d5d5" }} />
          <span style={{ width: 26, height: 6, borderRadius: 999, background: "#8e8e8e" }} />
        </div>

        {/* Hero Tagline */}
        <h1
          style={{
            margin: "0 0 30px",
            fontFamily: "var(--font-serif)",
            fontSize: 34,
            lineHeight: 1.24,
            fontWeight: 400,
            letterSpacing: "-0.02em",
            color: "#111111",
            textAlign: "center",
          }}
        >
          Your little memory
          <br />
          companion.
        </h1>

        {/* Auth Pills */}
        <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 13 }}>
          {error ? (
            <div
              style={{
                background: "#ffffff",
                borderRadius: 14,
                padding: "10px 14px",
                fontSize: 13,
                color: "var(--text-muted)",
                textAlign: "center",
                border: "1px solid rgba(0, 0, 0, 0.05)",
              }}
            >
              {error}
            </div>
          ) : null}

          <button
            type="button"
            onClick={handleAppleSignIn}
            disabled={loadingProvider !== null}
            style={{
              width: "100%",
              height: 56,
              background: "#ffffff",
              borderRadius: 999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              fontSize: 15.5,
              color: "#4f4f4f",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
              transition: "transform 140ms ease, opacity 140ms ease",
            }}
          >
            {loadingProvider === "apple" ? (
              <Loader2 size={18} className="smara-spin" />
            ) : (
              <>
                <AppleLogo />
                <span>Continue with Apple</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loadingProvider !== null}
            style={{
              width: "100%",
              height: 56,
              background: "#ffffff",
              borderRadius: 999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 12,
              fontSize: 15.5,
              color: "#4f4f4f",
              boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
              transition: "transform 140ms ease, opacity 140ms ease",
            }}
          >
            {loadingProvider === "google" ? (
              <Loader2 size={18} className="smara-spin" />
            ) : (
              <>
                <GoogleLogo />
                <span>Continue with Google</span>
              </>
            )}
          </button>
        </div>
      </main>

      {/* Footer Legal Links */}
      <footer
        style={{
          width: "100%",
          maxWidth: 340,
          display: "flex",
          justifyContent: "space-around",
          alignItems: "center",
        }}
      >
        <button
          type="button"
          onClick={() => setLegalSheet("privacy")}
          style={{
            fontFamily: "var(--font-legal)",
            fontSize: 16,
            letterSpacing: "0.02em",
            color: "#1a1a1a",
          }}
        >
          privacy policy
        </button>
        <button
          type="button"
          onClick={() => setLegalSheet("terms")}
          style={{
            fontFamily: "var(--font-legal)",
            fontSize: 16,
            letterSpacing: "0.02em",
            color: "#1a1a1a",
          }}
        >
          terms of service
        </button>
      </footer>

      <ModalSheet
        visible={legalSheet !== null}
        onClose={() => setLegalSheet(null)}
        ariaLabel={legalSheet === "privacy" ? "Privacy Policy" : "Terms of Service"}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2
            style={{
              margin: 0,
              fontFamily: "var(--font-serif)",
              fontSize: 24,
              fontWeight: 400,
            }}
          >
            {legalSheet === "privacy" ? "privacy policy" : "terms of service"}
          </h2>
          <button
            type="button"
            onClick={() => setLegalSheet(null)}
            aria-label="Close"
            className="smara-icon-btn"
            style={{ background: "var(--surface-muted)", color: "var(--text-muted)" }}
          >
            <X size={16} />
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: "var(--text-muted)" }}>
          {legalSheet === "privacy"
            ? "Smara stores your account details, saved vocabulary words, reading history, and spaced-repetition progress solely to personalize your daily reading and practice sessions. We never sell your data."
            : "By using Smara, you agree to use the service for personal vocabulary learning. Your saved words remain yours, and you may remove words or sign out at any time."}
        </p>
      </ModalSheet>
    </div>
  );
}
