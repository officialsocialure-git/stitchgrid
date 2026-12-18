"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { authService } from "@/services/auth.service";
import { isMobileWebViewport, mergeGuestDataOnLogin } from "@/services/buyerCheckout.service";
import { realtime } from "@/services/realtime.service";

function getSafePostLoginRedirect(): string | null {
  if (typeof window === "undefined") return null;
  const raw = new URLSearchParams(window.location.search).get("redirect") || "";
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    return raw;
  }
  return null;
}

function UserOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="sg-field-svg" aria-hidden="true">
      <path d="M20 21v-1.8a4.2 4.2 0 0 0-4.2-4.2H8.2A4.2 4.2 0 0 0 4 19.2V21M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
    </svg>
  );
}

function LockOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" className="sg-field-svg" aria-hidden="true">
      <rect x="4.5" y="10" width="15" height="11" rx="2.2" />
      <path d="M8 10V7a4 4 0 1 1 8 0v3M12 14.2v2.4" />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg viewBox="0 0 24 24" className="sg-eye-svg" aria-hidden="true">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <path d="M1 1l22 22" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" className="sg-eye-svg" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg viewBox="0 0 24 24" className="sg-arrow-svg" aria-hidden="true">
      <path d="M4 12h15M13 5l7 7-7 7" />
    </svg>
  );
}

function GoogleLogoSvg() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [postLoginRedirect, setPostLoginRedirect] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const googleClickLock = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotMsg, setForgotMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [forgotLoading, setForgotLoading] = useState(false);

  // Google fallback modal state (retained for compatibility)
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState("");
  const [customGoogleName, setCustomGoogleName] = useState("");
  const [showCustomGoogleInput, setShowCustomGoogleInput] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const savedIdentifier = localStorage.getItem("sg_remembered_identifier");
      const savedRemember = localStorage.getItem("sg_remember_me");
      if (savedIdentifier) {
        setIdentifier(savedIdentifier);
      }
      if (savedRemember !== null) {
        setRememberMe(savedRemember === "true");
      }
      const sessionExpired =
        isMobileWebViewport() &&
        new URLSearchParams(window.location.search).get("session") === "expired";

      if (sessionExpired) {
        setError("Your session has expired. Please sign in again.");
      }

      setPostLoginRedirect(getSafePostLoginRedirect());

      // Browser Back can revisit the login URL after a successful sign-in.
      // Validate the persisted token and send authenticated users back to
      // their workspace instead of showing the login form again.
      const token = localStorage.getItem("sg_token");
      if (token && !sessionExpired) {
        let cancelled = false;
        authService.me()
          .then((session) => {
            if (cancelled) return;
            const membership =
              session.activeMembership ||
              session.memberships?.find((item) => item.role === "ADMIN") ||
              session.memberships?.[0] ||
              null;
            const role = membership?.role;
            const safeRedirect = getSafePostLoginRedirect();
            const destination =
              role === "ADMIN"
                ? "/admin"
                : role === "BUYER"
                  ? safeRedirect || "/buyer/products"
                  : "/dashboard";
            window.location.replace(destination);
          })
          .catch(() => {
            // Invalid/expired tokens are cleared by the API client.
            // Network errors should not prevent a user from signing in.
          });

        return () => {
          cancelled = true;
        };
      }
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setError("Please enter your registered email address or mobile number.");
      return;
    }
    if (!password) {
      setError("Please enter your account password.");
      return;
    }

    setLoading(true);

    try {
      if (typeof window !== "undefined") {
        if (rememberMe) {
          localStorage.setItem("sg_remembered_identifier", trimmed);
          localStorage.setItem("sg_remember_me", "true");
        } else {
          localStorage.removeItem("sg_remembered_identifier");
          localStorage.setItem("sg_remember_me", "false");
        }
      }

      const res = await authService.login(trimmed, password);
      const adminMembership = res.memberships?.find((membership) => membership.role === "ADMIN");
      if (adminMembership) {
        await authService.switchContext(adminMembership.organizationId, "ADMIN");
      }
      const chosenMembership = adminMembership || res.activeMembership;
      localStorage.setItem("sg_user", JSON.stringify(res.user));
      if (chosenMembership) {
        localStorage.setItem("sg_membership", JSON.stringify(chosenMembership));
      }
      if (chosenMembership?.role === "BUYER") {
        await mergeGuestDataOnLogin().catch(() => {});
      }
      realtime.refreshAuthToken();
      window.dispatchEvent(new CustomEvent("sg_workspace_changed", { detail: chosenMembership }));
      const safeRedirect = getSafePostLoginRedirect();
      window.location.replace(
        adminMembership
          ? "/admin"
          : chosenMembership?.role === "BUYER"
            ? safeRedirect || "/buyer/products"
            : "/dashboard"
      );
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Failed to login. Please verify your credentials.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCredential = async (credential: string) => {
    setError(null);
    setGoogleLoading(true);
    try {
      const res = await authService.googleLogin({ credential });
      const adminMembership = res.memberships?.find((membership) => membership.role === "ADMIN");
      if (adminMembership) {
        await authService.switchContext(adminMembership.organizationId, "ADMIN");
      }
      const chosenMembership = adminMembership || res.activeMembership;
      localStorage.setItem("sg_user", JSON.stringify(res.user));
      if (chosenMembership) {
        localStorage.setItem("sg_membership", JSON.stringify(chosenMembership));
      } else {
        localStorage.removeItem("sg_membership");
      }
      if (!res.requiresOnboarding && chosenMembership?.role === "BUYER") {
        await mergeGuestDataOnLogin().catch(() => {});
      }
      realtime.refreshAuthToken();
      window.dispatchEvent(new CustomEvent("sg_workspace_changed", { detail: chosenMembership }));
      const safeRedirect = getSafePostLoginRedirect();
      window.location.replace(
        res.requiresOnboarding
          ? "/google-onboarding"
          : adminMembership
            ? "/admin"
            : chosenMembership?.role === "BUYER"
              ? safeRedirect || "/buyer/products"
              : "/dashboard"
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Google sign-in failed. Please try again.");
      setGoogleLoading(false);
    }
  };

  const handleGoogleLoginClick = async (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    setError(null);
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!clientId) {
      setError("Google sign-in is not configured yet. Please try email and password or contact support.");
      return;
    }

    if (googleClickLock.current) return;
    googleClickLock.current = true;
    setGoogleLoading(true);
    try {
      const googleWindow = window as typeof window & {
        google?: { accounts?: { id?: {
          initialize: (config: { client_id: string; callback: (response: { credential: string }) => void; auto_select?: boolean }) => void;
          prompt: () => void;
        } } };
        __stitchgridGoogleInitialized?: boolean;
        __stitchgridGoogleScriptLoading?: boolean;
      };

      const initializeGoogle = () => {
        const googleId = googleWindow.google?.accounts?.id;
        if (!googleId) throw new Error("Google sign-in could not be loaded. Please try again.");

        if (!googleWindow.__stitchgridGoogleInitialized) {
          googleId.initialize({
            client_id: clientId,
            callback: (response) => {
              if (response.credential) void handleGoogleCredential(response.credential);
              else {
                setGoogleLoading(false);
                googleClickLock.current = false;
              }
            },
            auto_select: false,
          });
          googleWindow.__stitchgridGoogleInitialized = true;
        }

        googleId.prompt();
        window.setTimeout(() => {
          setGoogleLoading(false);
          googleClickLock.current = false;
        }, 1500);
      };

      if (googleWindow.google?.accounts?.id) {
        initializeGoogle();
      } else {
        const existingScript = document.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]');
        if (existingScript) {
          existingScript.addEventListener("load", initializeGoogle, { once: true });
          existingScript.addEventListener("error", () => {
            setError("Unable to load Google sign-in. Please check your internet connection.");
            setGoogleLoading(false);
            googleClickLock.current = false;
          }, { once: true });
        } else if (!googleWindow.__stitchgridGoogleScriptLoading) {
          googleWindow.__stitchgridGoogleScriptLoading = true;
          const script = document.createElement("script");
          script.src = "https://accounts.google.com/gsi/client";
          script.async = true;
          script.defer = true;
          script.onload = initializeGoogle;
          script.onerror = () => {
            setError("Unable to load Google sign-in. Please check your internet connection.");
            setGoogleLoading(false);
            googleClickLock.current = false;
            googleWindow.__stitchgridGoogleScriptLoading = false;
          };
          document.head.appendChild(script);
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Google sign-in could not be started.");
      setGoogleLoading(false);
      googleClickLock.current = false;
    }
  };

  const executeGoogleLogin = (_email?: string, _name?: string) => handleGoogleLoginClick();
  const handleCustomGoogleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("Please use the secure Google account selector instead of entering an email manually.");
    setShowGoogleModal(false);
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotMsg(null);
    const trimmed = forgotIdentifier.trim();
    if (!trimmed) {
      setForgotMsg({ type: "error", text: "Please enter your registered email or mobile number." });
      return;
    }

    setForgotLoading(true);
    try {
      const res = await authService.forgotPassword(trimmed);
      setForgotMsg({
        type: "success",
        text: res.message || `Password reset instructions have been generated for ${trimmed}.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unable to initiate password reset for this identifier.";
      setForgotMsg({ type: "error", text: msg });
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="sg-login-stage">
      {/* Brand header positioned outside above the login card */}
      <div className="sg-login-brand">
        <img
          src="/images/auth/stitchgrid-logo.png"
          alt="STITCHGRID - The Garment Manufacturing Network"
          className="sg-login-logo"
        />
        <p className="sg-login-tagline">The operating network for garment manufacturing</p>
      </div>

      {/* Main White Login Card */}
      <div className="sg-login-card">
        <div className="sg-login-heading">
          <h1>Welcome Back</h1>
          <p>Sign in to your STITCHGRID account</p>
        </div>

        {error && (
          <div className="sg-auth-error" role="alert">
            <span className="material-symbols-outlined">error</span>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="sg-login-form">
          <div className="sg-field-group">
            <label htmlFor="identifier-input" className="sg-field-label">
              REGISTERED EMAIL OR MOBILE NUMBER
            </label>
            <div className="sg-input-shell">
              <UserOutlineIcon />
              <input
                id="identifier-input"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="name@company.com or mobile number"
              />
            </div>
          </div>

          <div className="sg-field-group">
            <label htmlFor="password-input" className="sg-field-label">
              ACCOUNT PASSWORD
            </label>
            <div className="sg-input-shell">
              <LockOutlineIcon />
              <input
                id="password-input"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="sg-eye-btn"
                title={showPassword ? "Hide password" : "Show password"}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <EyeIcon open={showPassword} />
              </button>
            </div>
          </div>

          <div className="sg-login-options">
            <label className="sg-remember-label">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="sg-remember-native"
              />
              <span className={`sg-remember-box ${rememberMe ? "checked" : ""}`} aria-hidden="true">
                {rememberMe && (
                  <svg viewBox="0 0 16 16">
                    <path d="M3.5 8.3 6.5 11.2 12.6 4.8" />
                  </svg>
                )}
              </span>
              <span>Remember me</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setForgotIdentifier(identifier);
                setShowForgotModal(true);
              }}
              className="sg-forgot-btn"
            >
              Forgot Password?
            </button>
          </div>

          <button type="submit" disabled={loading} className="sg-submit-btn">
            <span>{loading ? "Signing In..." : "Sign In"}</span>
            {!loading && <ArrowRightIcon />}
          </button>

          <div className="sg-or-divider">
            <span className="sg-or-line" />
            <span className="sg-or-text">OR</span>
            <span className="sg-or-line" />
          </div>

          <button
            type="button"
            onClick={handleGoogleLoginClick}
            disabled={googleLoading}
            className="sg-google-btn"
          >
            <GoogleLogoSvg />
            <span>{googleLoading ? "Signing in with Google..." : "Login with Google"}</span>
          </button>
        </form>

        <div className="sg-login-footer">
          <span>New to STITCHGRID?</span>
          <Link
            href={
              postLoginRedirect
                ? `/register?redirect=${encodeURIComponent(postLoginRedirect)}`
                : "/register"
            }
            className="sg-inline-gold-link"
          >
            <span>Register Organization</span>
            <ArrowRightIcon />
          </Link>
        </div>
      </div>

      {/* Legacy Google Dialog Modal kept if triggered programmatically */}
      {showGoogleModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!googleLoading) {
              setShowGoogleModal(false);
              setShowCustomGoogleInput(false);
            }
          }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] bg-white rounded-2xl shadow-2xl border border-gray-100 p-6 flex flex-col"
          >
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2.5">
                <GoogleLogoSvg />
                <span className="font-semibold text-gray-800 text-sm">Sign in with Google</span>
              </div>
              <button
                type="button"
                disabled={googleLoading}
                onClick={() => {
                  setShowGoogleModal(false);
                  setShowCustomGoogleInput(false);
                }}
                className="text-gray-400 hover:text-gray-700 p-1 rounded-lg disabled:opacity-40"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <div className="py-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={googleLoading}
                onClick={() => executeGoogleLogin("sumit@gmail.com", "Sumit")}
                className="w-full p-3 rounded-xl border border-gray-200 hover:border-[#E9DCCB] flex items-center justify-between"
              >
                <span className="text-sm font-semibold text-gray-900">Continue with Google Account</span>
                <span className="material-symbols-outlined text-gray-400 text-[18px]">chevron_right</span>
              </button>
              {showCustomGoogleInput && (
                <form onSubmit={handleCustomGoogleSubmit} className="mt-2 p-3 bg-gray-50 rounded-xl border border-gray-200 flex flex-col gap-2.5">
                  <input
                    type="email"
                    required
                    value={customGoogleEmail}
                    onChange={(e) => setCustomGoogleEmail(e.target.value)}
                    placeholder="youremail@gmail.com"
                    className="w-full h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm"
                  />
                  <input
                    type="text"
                    value={customGoogleName}
                    onChange={(e) => setCustomGoogleName(e.target.value)}
                    placeholder="Your Name (Optional)"
                    className="w-full h-10 px-3 rounded-lg border border-gray-300 bg-white text-sm"
                  />
                  <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#D68B0E] rounded-md">
                    Continue
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-[420px] bg-white rounded-2xl shadow-xl border border-[#E9DCCB] p-6 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[#D68B0E]">lock_reset</span>
                <h3 className="text-base font-bold text-gray-900">Reset Account Password</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowForgotModal(false);
                  setForgotMsg(null);
                }}
                className="text-gray-400 hover:text-gray-700 transition-colors p-1 rounded-lg"
                aria-label="Close password reset"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <p className="text-xs sm:text-sm text-gray-600 mt-3 leading-relaxed">
              Enter your registered email address or mobile number to receive password reset instructions.
            </p>

            {forgotMsg && (
              <div
                className={`mt-3 p-3 rounded-xl text-xs sm:text-[13px] flex items-center gap-2 ${
                  forgotMsg.type === "success"
                    ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border border-rose-200 text-rose-700"
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">
                  {forgotMsg.type === "success" ? "check_circle" : "error"}
                </span>
                <span>{forgotMsg.text}</span>
              </div>
            )}

            <form onSubmit={handleForgotPasswordSubmit} className="mt-4 flex flex-col gap-3">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Registered Email or Phone
                </label>
                <input
                  type="text"
                  required
                  value={forgotIdentifier}
                  onChange={(e) => setForgotIdentifier(e.target.value)}
                  placeholder="name@company.com or +91 9876543210"
                  className="w-full h-11 px-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-[#D68B0E]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 mt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotModal(false);
                    setForgotMsg(null);
                  }}
                  className="px-4 py-2 text-xs sm:text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#D68B0E] hover:bg-[#B87409] rounded-xl transition-all shadow-sm disabled:opacity-60"
                >
                  {forgotLoading ? "Submitting..." : "Continue"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
