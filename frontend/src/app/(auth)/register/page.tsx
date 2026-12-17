"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { authService } from "@/services/auth.service";
import { isMobileWebViewport, mergeGuestDataOnLogin } from "@/services/buyerCheckout.service";
import { realtime } from "@/services/realtime.service";

const CATEGORY_CAPABILITIES: Record<string, string[]> = {
  Garments: ["T-Shirts", "Shirts", "Hoodies", "Activewear", "Polo Shirts", "Denim & Jeans", "Trousers", "Dresses", "Kids Wear", "Knitwear"],
  Fabrics: ["Cotton", "Polyester", "Linen", "Silk", "Denim Fabric", "Rayon / Viscose", "Knitted Fabric", "Woven Fabric", "Wool", "Nylon", "Blended Fabric", "Georgette", "Chiffon", "Satin", "Canvas"],
  Trims: ["Buttons", "Zippers", "Woven Labels", "Printed Labels", "Threads", "Elastic", "Laces", "Ribbons", "Hooks & Eyes", "Interlining", "Buckles", "Rivets", "Eyelets", "Drawcords", "Patches", "Velcro", "Snaps", "D-rings"],
  Sampling: ["Proto Sample", "Fit Sample", "Size Set Sample", "Pre-production Sample", "Fabric Sample", "Print / Embroidery Sample"],
};
const CATEGORY_NAMES = Object.keys(CATEGORY_CAPABILITIES);

const AVAILABLE_PROCESSES = [
  "Cutting",
  "Stitching",
  "Printing",
  "Embroidery",
  "Washing",
  "Finishing",
  "Packing",
];

const ESTABLISHMENT_YEARS = Array.from({ length: 45 }, (_, i) => 2026 - i);

const SERVICEABLE_REGIONS = [
  "Delhi NCR, UP, Haryana",
  "Tamil Nadu & South India",
  "Gujarat & Western India",
  "Punjab & North India",
  "Bengal & Eastern India",
  "Pan-India (Domestic)",
  "Pan-India & Global Export",
];

const PIECE_MOQ_OPTIONS = ["30 pcs", "50 pcs", "100 pcs", "200 pcs", "300 pcs", "500 pcs", "1,000 pcs", "2,500 pcs", "5,000 pcs"];
const FABRIC_MOQ_OPTIONS = ["50 meters", "100 meters", "200 meters", "300 meters", "500 meters", "1,000 meters", "2,500 meters", "5,000 meters", "10,000 meters"];

function BackArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M19 12H5M12 19l-7-7 7-7" />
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

function ChevronRightIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

function CartOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="9" cy="20" r="1.6" />
      <circle cx="17" cy="20" r="1.6" />
      <path d="M2.5 3.5h2.6l2.3 11.2a1.5 1.5 0 0 0 1.5 1.2h8.5a1.5 1.5 0 0 0 1.4-1.1L20.5 7H6" />
    </svg>
  );
}

function CubeOutlineIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 2.8 8 4.6v9.2l-8 4.6-8-4.6V7.4l8-4.6Z" />
      <path d="m4 7.4 8 4.6 8-4.6M12 12v9.2" />
    </svg>
  );
}

function FieldIcon({ kind }: { kind: "person" | "building" | "mail" | "phone" | "lock" }) {
  if (kind === "person") {
    return (
      <svg viewBox="0 0 24 24" className="sg-field-svg" aria-hidden="true">
        <path d="M20 21v-1.8a4.2 4.2 0 0 0-4.2-4.2H8.2A4.2 4.2 0 0 0 4 19.2V21M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
      </svg>
    );
  }
  if (kind === "building") {
    return (
      <svg viewBox="0 0 24 24" className="sg-field-svg" aria-hidden="true">
        <path d="M4 21V5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 14 5v16M14 9h4.5A1.5 1.5 0 0 1 20 10.5V21M2.5 21h19" />
        <path d="M7.5 7.5h1M10.5 7.5h1M7.5 11h1M10.5 11h1M7.5 14.5h1M10.5 14.5h1M16.5 13h1M16.5 16.5h1" />
      </svg>
    );
  }
  if (kind === "mail") {
    return (
      <svg viewBox="0 0 24 24" className="sg-field-svg" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2.2" />
        <path d="m4.2 6.8 7.8 5.7 7.8-5.7" />
      </svg>
    );
  }
  if (kind === "phone") {
    return (
      <svg viewBox="0 0 24 24" className="sg-field-svg" aria-hidden="true">
        <path d="M5.5 3.5h3.2a1 1 0 0 1 1 .8l.8 3.3a1 1 0 0 1-.3 1L8.4 10.4a13.5 13.5 0 0 0 5.2 5.2l1.8-1.8a1 1 0 0 1 1-.3l3.3.8a1 1 0 0 1 .8 1v3.2a1.5 1.5 0 0 1-1.6 1.5A15.5 15.5 0 0 1 4 5.1 1.5 1.5 0 0 1 5.5 3.5Z" />
      </svg>
    );
  }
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

function RegisterContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type")?.toUpperCase();

  const [step, setStep] = useState<0 | 1 | 2>(() =>
    typeParam === "BUYER" || typeParam === "SUPPLIER" ? 1 : 0
  );
  const [selectedAccountType, setSelectedAccountType] = useState<"BUYER" | "SUPPLIER" | null>(() =>
    typeParam === "BUYER" ? "BUYER" : typeParam === "SUPPLIER" ? "SUPPLIER" : null
  );

  const [fullName, setFullName] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [role, setRole] = useState<"Manufacturer" | "Brand / Buyer" | "Both">(() =>
    typeParam === "SUPPLIER" ? "Manufacturer" : "Brand / Buyer"
  );
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2 (Manufacturer Details)
  const [gstNumber, setGstNumber] = useState("");
  const [establishmentYear, setEstablishmentYear] = useState<number>(2018);
  const [factoryLocation, setFactoryLocation] = useState("");
  const [serviceableRegion, setServiceableRegion] = useState(SERVICEABLE_REGIONS[0]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(["Garments"]);
  const [selectedCapabilities, setSelectedCapabilities] = useState<string[]>(["T-Shirts", "Shirts", "Hoodies", "Activewear"]);
  const [selectedProcesses, setSelectedProcesses] = useState<string[]>([
    "Cutting",
    "Stitching",
    "Printing",
    "Washing",
    "Packing",
  ]);
  const [monthlyCapacity, setMonthlyCapacity] = useState("");
  const [moq, setMoq] = useState("300 pcs");
  const [fabricMoq, setFabricMoq] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeParam === "BUYER") {
      setSelectedAccountType("BUYER");
      setRole("Brand / Buyer");
      setStep((curr) => (curr === 2 ? 2 : 1));
    } else if (typeParam === "SUPPLIER") {
      setSelectedAccountType("SUPPLIER");
      setRole("Manufacturer");
      setStep((curr) => (curr === 2 ? 2 : 1));
    } else {
      setStep(0);
    }
    setError(null);
  }, [typeParam]);

  const handleContinueSelection = () => {
    if (!selectedAccountType) return;
    setRole(selectedAccountType === "SUPPLIER" ? "Manufacturer" : "Brand / Buyer");
    setError(null);
    router.push(`/register?type=${selectedAccountType}`);
  };

  const handleStep1Submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || !organizationName.trim()) {
      setError("Please complete your contact person and organization name.");
      return;
    }
    if (!email.trim()) {
      setError("Please enter your work email address.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please enter a valid work email address.");
      return;
    }
    if (phone.trim().replace(/\D/g, "").length < 6) {
      setError("Please enter a valid mobile number.");
      return;
    }
    if (password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }

    if (role === "Manufacturer" || role === "Both") {
      setStep(2);
    } else {
      void executeRegistration();
    }
  };

  const toggleCapability = (cap: string) => {
    setSelectedCapabilities((curr) =>
      curr.includes(cap) ? curr.filter((c) => c !== cap) : [...curr, cap]
    );
  };

  const toggleProcess = (proc: string) => {
    setSelectedProcesses((curr) =>
      curr.includes(proc) ? curr.filter((p) => p !== proc) : [...curr, proc]
    );
  };

  const executeRegistration = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    if (role === "Manufacturer" || role === "Both") {
      if (
        !gstNumber.trim() ||
        !factoryLocation.trim() ||
        !monthlyCapacity.trim() ||
        selectedCategories.length === 0 ||
        selectedCapabilities.length === 0 ||
        selectedProcesses.length === 0
      ) {
        setError("Please complete all required manufacturer details.");
        return;
      }
    }

    setLoading(true);
    const accountTypeMapped: "BUYER" | "SUPPLIER" | "BOTH" =
      role === "Brand / Buyer" ? "BUYER" : role === "Manufacturer" ? "SUPPLIER" : "BOTH";

    try {
      const payload = {
        fullName: fullName.trim(),
        organizationName: organizationName.trim(),
        accountType: accountTypeMapped,
        email: email.trim(),
        phone: phone.trim().replace(/\s+/g, ""),
        password,
        ...(accountTypeMapped !== "BUYER"
          ? {
              gstNumber: gstNumber.trim().toUpperCase(),
              establishmentYear: establishmentYear || undefined,
              factoryLocation: factoryLocation.trim(),
              serviceableRegions: serviceableRegion || undefined,
              categories: selectedCategories,
              capabilities: selectedCapabilities,
              keyProcesses: selectedProcesses,
              monthlyCapacity: monthlyCapacity.trim(),
              moq: moq || undefined,
              ...(fabricMoq ? { fabricMoq } : {}),
            }
          : {}),
      };

      const res = await authService.signup(payload);
      const adminMembership = res.memberships?.find((membership) => membership.role === "ADMIN");
      if (adminMembership) {
        await authService.switchContext(adminMembership.organizationId, "ADMIN");
      }
      const chosenMembership = adminMembership || res.activeMembership;
      localStorage.setItem("sg_user", JSON.stringify(res.user));
      if (chosenMembership) {
        localStorage.setItem("sg_membership", JSON.stringify(chosenMembership));
      }
      if (isMobileWebViewport() && chosenMembership?.role === "BUYER") {
        await mergeGuestDataOnLogin().catch(() => {});
      }
      realtime.refreshAuthToken();
      window.dispatchEvent(new CustomEvent("sg_workspace_changed", { detail: chosenMembership }));
      const rawRedirect =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("redirect") || ""
          : "";
      const safeRedirect =
        rawRedirect.startsWith("/") && !rawRedirect.startsWith("//") ? rawRedirect : "";
      window.location.href = adminMembership
        ? "/admin"
        : chosenMembership?.role === "BUYER"
          ? safeRedirect || "/buyer/products"
          : "/dashboard";
    } catch (err: unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Registration failed. Please review your details.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (step === 0) {
    return (
      <div className="register-flow">
        <section className="register-role-screen">
          <div className="register-role-inner">
            <div className="register-role-top">
              <Link href="/" className="register-back" aria-label="Back to welcome">
                <BackArrowIcon />
              </Link>
              <img
                src="/images/auth/stitchgrid-logo.png"
                alt="STITCHGRID - The Garment Manufacturing Network"
                className="register-role-logo"
              />
              <span className="register-back-spacer" />
            </div>

            <header className="register-role-heading">
              <h1>Create Your Account</h1>
              <p>Join STITCHGRID as a Buyer or Supplier</p>
            </header>

            <div className="register-role-cards" role="radiogroup" aria-label="Choose account type">
              <button
                type="button"
                role="radio"
                aria-checked={selectedAccountType === "BUYER"}
                onClick={() => setSelectedAccountType("BUYER")}
                className={`register-role-card ${selectedAccountType === "BUYER" ? "selected" : ""}`}
              >
                <img
                  src="https://res.cloudinary.com/yvf288wf/image/upload/v1797486782/stitchgrid/static/frontend/frontend/auth/role-buyer.jpg"
                  alt="Buyer"
                  className="register-role-art-img"
                />
                <span className="register-role-copy">
                  <span className="register-role-title-row">
                    <strong>Buyer</strong>
                    <span className={`register-radio ${selectedAccountType === "BUYER" ? "checked" : ""}`} aria-hidden="true">
                      {selectedAccountType === "BUYER" && <span className="register-radio-inner" />}
                    </span>
                  </span>
                  <span className="register-role-description">
                    Source garments, fabrics, trims and manufacturing from verified suppliers.
                  </span>
                  <span className="register-role-feature">
                    <CartOutlineIcon />
                    <span>Buy | Request Quotes | Manage Orders</span>
                  </span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={selectedAccountType === "SUPPLIER"}
                onClick={() => setSelectedAccountType("SUPPLIER")}
                className={`register-role-card ${selectedAccountType === "SUPPLIER" ? "selected" : ""}`}
              >
                <img
                  src="https://res.cloudinary.com/yvf288wf/image/upload/v1797486783/stitchgrid/static/frontend/frontend/auth/role-supplier.jpg"
                  alt="Supplier"
                  className="register-role-art-img"
                />
                <span className="register-role-copy">
                  <span className="register-role-title-row">
                    <strong>Supplier</strong>
                    <span className={`register-radio ${selectedAccountType === "SUPPLIER" ? "checked" : ""}`} aria-hidden="true">
                      {selectedAccountType === "SUPPLIER" && <span className="register-radio-inner" />}
                    </span>
                  </span>
                  <span className="register-role-description">
                    Showcase your manufacturing capabilities, receive RFQs, and grow your business.
                  </span>
                  <span className="register-role-feature">
                    <CubeOutlineIcon />
                    <span>Get RFQs | Share Quotes | Win Orders</span>
                  </span>
                </span>
              </button>
            </div>

            <button
              type="button"
              disabled={!selectedAccountType}
              onClick={handleContinueSelection}
              className="register-role-continue"
            >
              <span>Continue</span>
              <ArrowRightIcon />
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="register-flow">
      <div className="register-form-stage">
        {step === 1 && (
          <div className="register-form-card">
            <div className="register-form-heading">
              <img
                src="/images/auth/stitchgrid-logo.png"
                alt="STITCHGRID - The Garment Manufacturing Network"
              />
              <h1>
                {role === "Manufacturer"
                  ? "Register as Manufacturer"
                  : "Create Your Organization Account"}
              </h1>
              <p>
                {role === "Manufacturer"
                  ? "List your factory, receive RFQs and grow your business."
                  : "Join India's B2B garment sourcing network."}
              </p>
            </div>

            {error && (
              <div className="sg-auth-error" role="alert">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined">error</span>
                  <span>{error}</span>
                </div>
                {(error.includes("already registered") || error.includes("conflict")) && (
                  <Link href="/login" className="sg-auth-error-signin">
                    Sign In →
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleStep1Submit} className="register-step1-form">
              <div>
                <label htmlFor="reg-fullname" className="register-form-label">
                  CONTACT PERSON FULL NAME *
                </label>
                <div className="register-input-icon">
                  <FieldIcon kind="person" />
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Amit Sharma"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-orgname" className="register-form-label">
                  REGISTERED ORGANIZATION NAME *
                </label>
                <div className="register-input-icon">
                  <FieldIcon kind="building" />
                  <input
                    id="reg-orgname"
                    type="text"
                    required
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="Asha Apparel Mills Pvt Ltd"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-email" className="register-form-label">
                  WORK EMAIL *
                </label>
                <div className="register-input-icon">
                  <FieldIcon kind="mail" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="amit@ashapparel.in"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-phone" className="register-form-label">
                  MOBILE NUMBER *
                </label>
                <div className="register-input-icon">
                  <FieldIcon kind="phone" />
                  <input
                    id="reg-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 9876543210"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="reg-password" className="register-form-label">
                  PASSWORD (MIN 10 CHARACTERS) *
                </label>
                <div className="register-input-icon">
                  <FieldIcon kind="lock" />
                  <input
                    id="reg-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={10}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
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

              <button type="submit" disabled={loading} className="register-primary-btn">
                <span>
                  {role === "Brand / Buyer"
                    ? loading
                      ? "Creating..."
                      : "Create Account"
                    : loading
                      ? "Saving..."
                      : "Continue to Factory Details"}
                </span>
                {!loading && <ArrowRightIcon />}
              </button>
            </form>

            <div className="register-footer">
              <span>Already registered?</span>
              <Link href="/login" className="register-signin-link">
                <span>Sign In</span>
                <ChevronRightIcon />
              </Link>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="register-form-card">
            <div className="register-manufacturer-heading">
              <img
                src="/images/auth/stitchgrid-logo.png"
                alt="STITCHGRID"
                className="register-manufacturer-logo"
              />
              <h1>Manufacturer Details</h1>
              <p>
                Tell us about your manufacturing capability to get verified and receive relevant business opportunities.
              </p>
              <span className="register-step-label">Step 2 of 2</span>
              <div className="register-progress-track">
                <div className="register-progress-fill" />
              </div>
            </div>

            {error && (
              <div className="sg-auth-error" role="alert">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="material-symbols-outlined">error</span>
                  <span>{error}</span>
                </div>
              </div>
            )}

            <form onSubmit={executeRegistration} className="flex flex-col gap-4">
              <div>
                <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2.5">
                  Business &amp; Factory Information
                </h2>
                <div className="flex flex-col gap-3">
                  <div>
                    <label className="register-form-label">GST Number *</label>
                    <div className="register-input-icon">
                      <input
                        type="text"
                        required
                        value={gstNumber}
                        onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                        placeholder="09ABCDE1234F1Z5"
                        className="font-mono uppercase"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="register-form-label">Establishment Year *</label>
                    <div className="relative">
                      <select
                        value={establishmentYear}
                        onChange={(e) => setEstablishmentYear(Number(e.target.value))}
                        className="w-full h-[50px] px-3.5 pr-9 rounded-xl border border-[#E9DCCB] bg-white text-sm text-slate-900 focus:outline-none focus:border-[#D68B0E] appearance-none cursor-pointer"
                      >
                        {ESTABLISHMENT_YEARS.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-3 text-slate-400 pointer-events-none text-[20px]">
                        expand_more
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="register-form-label">Factory Location *</label>
                    <div className="register-input-icon">
                      <input
                        type="text"
                        required
                        value={factoryLocation}
                        onChange={(e) => setFactoryLocation(e.target.value)}
                        placeholder="Noida, Uttar Pradesh"
                      />
                      <span className="material-symbols-outlined text-slate-400 text-[19px]">
                        location_on
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="register-form-label">Serviceable Regions *</label>
                    <div className="relative">
                      <select
                        value={serviceableRegion}
                        onChange={(e) => setServiceableRegion(e.target.value)}
                        className="w-full h-[50px] px-3.5 pr-9 rounded-xl border border-[#E9DCCB] bg-white text-sm text-slate-900 focus:outline-none focus:border-[#D68B0E] appearance-none cursor-pointer"
                      >
                        {SERVICEABLE_REGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-3 text-slate-400 pointer-events-none text-[20px]">
                        expand_more
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="register-form-label">What do you manufacture / supply? *</label>
                <p className="text-xs text-slate-500 mb-2">
                  Select all categories that apply to your business.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {CATEGORY_NAMES.map((category) => {
                    const active = selectedCategories.includes(category);
                    return (
                      <button
                        key={category}
                        type="button"
                        onClick={() => {
                          setSelectedCategories((current) =>
                            active ? current.filter((item) => item !== category) : [...current, category]
                          );
                          if (active) {
                            setSelectedCapabilities((current) =>
                              current.filter((cap) => !CATEGORY_CAPABILITIES[category].includes(cap))
                            );
                          }
                        }}
                        className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-bold flex items-center gap-2 transition-all ${
                          active
                            ? "border-[#D68B0E] bg-[#F8E0C8] text-[#D68B0E]"
                            : "border-slate-200 bg-white text-slate-700 hover:border-[#D68B0E]"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[19px]">
                          {active ? "check_box" : "check_box_outline_blank"}
                        </span>
                        <span>{category}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedCategories.length === 0 && (
                  <p className="text-xs text-rose-600 mt-1.5">Select at least one supplier category.</p>
                )}

                <label className="register-form-label mt-4">Manufacturing Capabilities *</label>
                <p className="text-xs text-slate-500 mb-2">
                  Select specific products / services for each category.
                </p>
                {selectedCategories.map((category) => (
                  <div key={category} className="mb-2.5 rounded-xl border border-[#E9DCCB] overflow-hidden">
                    <div className="bg-[#F8E0C8] px-3.5 py-2.5 text-xs font-bold text-[#17181C]">
                      {category}
                    </div>
                    <div className="p-2.5 flex flex-wrap gap-1.5 bg-white">
                      {CATEGORY_CAPABILITIES[category].map((cap) => {
                        const active = selectedCapabilities.includes(cap);
                        return (
                          <button
                            key={cap}
                            type="button"
                            onClick={() => toggleCapability(cap)}
                            className={`px-2.5 py-1.5 rounded-full border text-xs font-medium ${
                              active
                                ? "border-[#E9DCCB] bg-[#F8E0C8] text-[#D68B0E] font-bold"
                                : "border-[#E9DCCB] bg-white text-slate-600"
                            }`}
                          >
                            {cap}
                            {active ? " ×" : ""}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="register-form-label">Key Processes / Operations *</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {AVAILABLE_PROCESSES.map((proc) => {
                    const isChecked = selectedProcesses.includes(proc);
                    return (
                      <button
                        key={proc}
                        type="button"
                        onClick={() => toggleProcess(proc)}
                        className={`min-h-[48px] flex items-center gap-2 px-3 rounded-xl border text-xs font-semibold text-left transition-all ${
                          isChecked
                            ? "bg-[#F8E0C8] border-[#D68B0E] text-[#D68B0E]"
                            : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                        }`}
                      >
                        <span className="material-symbols-outlined text-[19px]">
                          {isChecked ? "check_box" : "check_box_outline_blank"}
                        </span>
                        <span>{proc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div>
                  <label className="register-form-label">Monthly Production Capacity *</label>
                  <div className="register-input-icon">
                    <input
                      type="text"
                      required
                      value={monthlyCapacity}
                      onChange={(e) => setMonthlyCapacity(e.target.value)}
                      placeholder="50,000 pcs"
                    />
                  </div>
                </div>

                <div>
                  <label className="register-form-label">Minimum Order Quantity – Pieces (PCS)</label>
                  <div className="relative">
                    <select
                      value={moq}
                      onChange={(e) => setMoq(e.target.value)}
                      className="w-full h-[50px] px-3.5 pr-9 rounded-xl border border-[#E9DCCB] bg-white text-sm text-slate-900 focus:outline-none focus:border-[#D68B0E] appearance-none cursor-pointer"
                    >
                      {PIECE_MOQ_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined absolute right-3 top-3 text-slate-400 pointer-events-none text-[20px]">
                      expand_more
                    </span>
                  </div>
                </div>

                <div>
                  <label className="register-form-label">Minimum Order Quantity – Fabric (Meters) (Optional)</label>
                  <div className="relative">
                    <select
                      value={fabricMoq}
                      onChange={(e) => setFabricMoq(e.target.value)}
                      className="w-full h-[50px] px-3.5 pr-9 rounded-xl border border-[#E9DCCB] bg-white text-sm text-slate-900 focus:outline-none focus:border-[#D68B0E] appearance-none cursor-pointer"
                    >
                      <option value="">Select Fabric MOQ</option>
                      {FABRIC_MOQ_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <span className="material-symbols-outlined absolute right-3 top-3 text-slate-400 pointer-events-none text-[20px]">
                      expand_more
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep(1);
                  }}
                  className="px-3 py-3 text-sm font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  ← Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="register-primary-btn flex-1 mt-0"
                >
                  <span>{loading ? "Registering..." : "Create Account"}</span>
                  {!loading && <ArrowRightIcon />}
                </button>
              </div>
            </form>

            <div className="register-footer">
              <span>Already registered?</span>
              <Link href="/login" className="register-signin-link">
                <span>Sign In</span>
                <ChevronRightIcon />
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="register-form-stage">
          <div className="register-form-card text-center text-sm text-slate-500">
            Loading registration...
          </div>
        </div>
      }
    >
      <RegisterContent />
    </Suspense>
  );
}
