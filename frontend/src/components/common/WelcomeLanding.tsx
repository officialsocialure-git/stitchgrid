"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

function AccountIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21v-1.8a4.2 4.2 0 0 0-4.2-4.2H8.2A4.2 4.2 0 0 0 4 19.2V21M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" /></svg>;
}

function LockIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="10" width="15" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></svg>;
}

function ArrowIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7" /></svg>;
}

function TrustIcon({ type }: { type: "shield" | "layers" | "network" }) {
  if (type === "shield") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 20 6v5c0 5.2-3.4 8.5-8 10-4.6-1.5-8-4.8-8-10V6l8-3Z" /><path d="m8 12 2.5 2.5L16 9" /></svg>;
  if (type === "layers") return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5M3 16l9 5 9-5" /></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="5" rx="1" /><rect x="2.5" y="16.5" width="6" height="5" rx="1" /><rect x="15.5" y="16.5" width="6" height="5" rx="1" /><path d="M12 7.5v5m-6.5 4v-4h13v4" /></svg>;
}

export default function WelcomeLanding() {
  const router = useRouter();

  useEffect(() => {
    if (localStorage.getItem("sg_token")) router.replace("/dashboard");
  }, [router]);

  return (
    <main className="welcome-page">
      <div className="welcome-shell">
        <img className="welcome-logo" src="/images/welcome/stitchgrid-logo.png" alt="STITCHGRID — The Garment Manufacturing Network" />

        <section className="welcome-collage" aria-label="Garment manufacturing">
          <span className="welcome-spark welcome-spark-left"><i /><i /><i /></span>
          <span className="welcome-spark welcome-spark-right"><i /><i /><i /></span>
          <div className="welcome-photo welcome-photo-left"><img src="/images/welcome/welcome-fabrics.jpg" alt="Rolled garment fabrics" /></div>
          <div className="welcome-photo welcome-photo-right"><img src="/images/welcome/welcome-sewing.jpg" alt="Sewing machine stitching fabric" /></div>
          <div className="welcome-photo welcome-photo-center"><img src="/images/welcome/welcome-shirts.jpg" alt="Finished shirts on hangers" /></div>
        </section>

        <section className="welcome-copy">
          <h1>The Operating Network for <span>Garment Manufacturing</span></h1>
          <div className="welcome-underline" />
          <p>Connect with verified manufacturers, discover suppliers, manage RFQs, samples, orders and payments — all in one network.</p>
        </section>

        <div className="welcome-actions">
          <button className="welcome-primary" type="button" onClick={() => router.push("/dashboard?guest=1")}>
            <AccountIcon /><span>Continue</span><ArrowIcon />
          </button>
          <Link className="welcome-secondary" href="/login">
            <LockIcon /><span>Already have an account?</span>
          </Link>
          <Link className="welcome-register" href="/register">
            <span className="welcome-register-intro">New to STITCHGRID?</span>
            <strong>Register Organization</strong>
            <ArrowIcon />
          </Link>
        </div>

        <section className="welcome-trust" aria-label="STITCHGRID benefits">
          <div className="welcome-trust-item">
            <span className="welcome-trust-icon mint"><TrustIcon type="shield" /></span>
            <span>Verified<br />Suppliers</span>
          </div>
          <span className="welcome-trust-divider" />
          <div className="welcome-trust-item">
            <span className="welcome-trust-icon lavender"><TrustIcon type="layers" /></span>
            <span>Secure<br />Transactions</span>
          </div>
          <span className="welcome-trust-divider" />
          <div className="welcome-trust-item">
            <span className="welcome-trust-icon mint"><TrustIcon type="network" /></span>
            <span>End-to-End<br />Manufacturing</span>
          </div>
        </section>

        <div className="welcome-members">
          <span className="welcome-avatars" aria-hidden="true">
            <i>●</i><i>●</i><i>●</i>
          </span>
          <span><strong>500+</strong> Active Members</span>
        </div>
      </div>
    </main>
  );
}
