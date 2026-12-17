"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { authService } from "@/services/auth.service";
import { isMobileWebViewport } from "@/services/buyerCheckout.service";

function AccountIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 21v-1.8a4.2 4.2 0 0 0-4.2-4.2H8.2A4.2 4.2 0 0 0 4 19.2V21M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4.5" y="10" width="15" height="11" rx="2.2" />
      <path d="M8 10V7a4 4 0 1 1 8 0v3M12 14.2v2.4" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 12h15M13 5l7 7-7 7" />
    </svg>
  );
}

function TrustIcon({ type }: { type: "shield" | "layers" | "network" }) {
  if (type === "shield") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3 20 6v5c0 5.2-3.4 8.5-8 10-4.6-1.5-8-4.8-8-10V6l8-3Z" />
        <path d="m8.5 12.2 2.3 2.3L15.8 9.5" />
      </svg>
    );
  }
  if (type === "layers") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m12 3 9 5-9 5-9-5 9-5Z" fill="currentColor" stroke="none" opacity="0.92" />
        <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="9" y="2.5" width="6" height="5" rx="1" />
      <rect x="2.5" y="16.5" width="6" height="5" rx="1" />
      <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
      <path d="M12 7.5v5m-6.5 4v-4h13v4" />
    </svg>
  );
}

function AvatarBadgeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.4" fill="currentColor" />
      <path d="M5.5 19.5c0-3.2 2.9-5.3 6.5-5.3s6.5 2.1 6.5 5.3" fill="currentColor" />
    </svg>
  );
}

export default function WelcomeLanding() {
  const router = useRouter();

  useEffect(() => {
    if (!localStorage.getItem("sg_token")) return;

    const routeByRole = (roleValue?: string | null) => {
      const role = String(roleValue || "").toUpperCase();
      if (role === "ADMIN") router.replace("/admin");
      else if (role === "BUYER") router.replace("/buyer/products");
      else router.replace("/dashboard");
    };

    if (!isMobileWebViewport()) {
      try {
        const raw = localStorage.getItem("sg_membership");
        const m = raw ? JSON.parse(raw) : null;
        routeByRole(m?.role);
      } catch {
        router.replace("/dashboard");
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const profile = await authService.me();
        if (cancelled) return;
        const activeMembership = profile.activeMembership || profile.memberships?.[0] || null;
        localStorage.setItem(
          "sg_user",
          JSON.stringify({
            id: profile.id,
            fullName: profile.fullName,
            email: profile.email,
            phone: profile.phone,
            isActive: true,
          })
        );
        if (activeMembership) {
          localStorage.setItem("sg_membership", JSON.stringify(activeMembership));
        } else {
          localStorage.removeItem("sg_membership");
        }
        routeByRole(activeMembership?.role);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        const isAuthRejection =
          /401|403|unauthori[sz]ed|invalid.*token|token.*expired|jwt.*expired|user not found|account is inactive|authentication required/i.test(
            msg
          );
        if (isAuthRejection) {
          authService.logout();
          return;
        }
        // Transient network outage: match mobile-app restoreSession() by keeping stored session
        try {
          const rawUser = localStorage.getItem("sg_user");
          const rawMember = localStorage.getItem("sg_membership");
          if (rawUser && rawMember) {
            routeByRole(JSON.parse(rawMember)?.role);
          }
        } catch {
          // stay on Welcome
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="welcome-viewport">
      <main className="welcome-page">
        <div className="welcome-shell">
          <img
            className="welcome-logo"
            src="/images/auth/stitchgrid-logo.png"
            alt="STITCHGRID - The Garment Manufacturing Network"
          />

          <section className="welcome-collage" aria-label="Garment manufacturing">
            <span className="welcome-spark welcome-spark-left" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="welcome-spark welcome-spark-right" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <div className="welcome-photo welcome-photo-left">
              <img src="https://res.cloudinary.com/yvf288wf/image/upload/v1797486786/stitchgrid/static/frontend/frontend/auth/welcome-fabrics.jpg" alt="Rolled garment fabrics" />
            </div>
            <div className="welcome-photo welcome-photo-right">
              <img src="https://res.cloudinary.com/yvf288wf/image/upload/v1797486787/stitchgrid/static/frontend/frontend/auth/welcome-sewing.jpg" alt="Sewing machine stitching fabric" />
            </div>
            <div className="welcome-photo welcome-photo-center">
              <img src="https://res.cloudinary.com/yvf288wf/image/upload/v1797486788/stitchgrid/static/frontend/frontend/auth/welcome-shirts.jpg" alt="Finished shirts on hangers" />
            </div>
          </section>

          <section className="welcome-copy">
            <h1>
              The Operating Network for <span>Garment Manufacturing</span>
            </h1>
            <div className="welcome-underline" aria-hidden="true" />
            <p>
              Connect with verified manufacturers, discover suppliers, manage RFQs, samples, orders and payments — all in one network.
            </p>
          </section>

          <div className="welcome-actions">
            <button
              className="welcome-primary"
              type="button"
              onClick={() => router.push("/buyer/products?guest=1")}
            >
              <AccountIcon />
              <span>Continue</span>
              <ArrowIcon />
            </button>

            <Link className="welcome-secondary" href="/login">
              <LockIcon />
              <span>Already have an account?</span>
            </Link>

            <Link className="welcome-register" href="/register">
              <span className="welcome-register-intro">New to STITCHGRID?</span>
              <strong>Register Organization</strong>
              <ArrowIcon />
            </Link>
          </div>

          <section className="welcome-trust" aria-label="STITCHGRID benefits">
            <div className="welcome-trust-item">
              <span className="welcome-trust-icon mint">
                <TrustIcon type="shield" />
              </span>
              <span>
                Verified
                <br />
                Suppliers
              </span>
            </div>
            <span className="welcome-trust-divider" aria-hidden="true" />
            <div className="welcome-trust-item">
              <span className="welcome-trust-icon lavender">
                <TrustIcon type="layers" />
              </span>
              <span>
                Secure
                <br />
                Transactions
              </span>
            </div>
            <span className="welcome-trust-divider" aria-hidden="true" />
            <div className="welcome-trust-item">
              <span className="welcome-trust-icon mint">
                <TrustIcon type="network" />
              </span>
              <span>
                End-to-End
                <br />
                Manufacturing
              </span>
            </div>
          </section>

          <div className="welcome-members">
            <span className="welcome-avatars" aria-hidden="true">
              <i>
                <AvatarBadgeIcon />
              </i>
              <i>
                <AvatarBadgeIcon />
              </i>
              <i>
                <AvatarBadgeIcon />
              </i>
            </span>
            <span>
              <strong>500+</strong> Active Members
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
