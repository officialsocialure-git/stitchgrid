"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  getAddressById,
  readBuyerAuthScope,
  saveBuyerAddress,
  validateAddressForm,
  type AddressFieldErrors,
  type AddressFormValues,
} from "@/services/buyerCheckout.service";
import { CheckoutStepperHeader, TrustSecurityBanner } from "./CheckoutStepperHeader";
import "@/app/guest-marketplace.css";
import "@/app/checkout.css";

export default function BuyerAddAddressPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("editId") || "";
  const returnTo = searchParams.get("returnTo") || "";
  const pinLookupRequest = useRef(0);

  const [form, setForm] = useState<AddressFormValues>({
    fullName: "",
    phone: "",
    addressLine: "",
    pincode: "",
    locality: "",
    city: "",
    district: "",
    state: "",
    isDefault: true,
  });
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [pinLookupBusy, setPinLookupBusy] = useState(false);
  const [pinLookupMessage, setPinLookupMessage] = useState("");

  useEffect(() => {
    if (!editId) return;
    const found = getAddressById(editId);
    if (found) {
      setForm({
        fullName: found.fullName,
        phone: found.phone,
        addressLine: found.addressLine,
        pincode: found.pincode,
        locality: found.locality,
        city: found.city,
        district: found.district,
        state: found.state,
        isDefault: found.isDefault,
      });
    }
  }, [editId]);

  const guestMode = useMemo(() => {
    const scope = readBuyerAuthScope();
    return !scope.isBuyer || searchParams.get("guest") === "1";
  }, [searchParams]);

  const setField = <K extends keyof AddressFormValues>(key: K, value: AddressFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (submitError) setSubmitError("");
  };

  const handlePincodeChange = async (rawValue: string) => {
    const pincode = rawValue.replace(/\D/g, "").slice(0, 6);
    setField("pincode", pincode);
    setPinLookupMessage("");
    const requestId = ++pinLookupRequest.current;

    if (pincode.length !== 6) {
      setPinLookupBusy(false);
      setForm((prev) => ({ ...prev, locality: "", city: "", district: "", state: "" }));
      return;
    }

    setPinLookupBusy(true);
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
      if (!response.ok) throw new Error("PIN lookup failed");
      const payload = await response.json();
      if (requestId !== pinLookupRequest.current) return;
      const result = Array.isArray(payload) ? payload[0] : null;
      const offices = Array.isArray(result?.PostOffice) ? result.PostOffice : [];
      if (result?.Status !== "Success" || offices.length === 0) {
        setPinLookupMessage("PIN code not found. Please enter location details manually.");
        return;
      }
      const office = offices[0];
      setForm((prev) => ({
        ...prev,
        pincode,
        locality: office.Name || prev.locality,
        city:
          office.Block && office.Block !== "NA" ? office.Block : office.District || prev.city,
        district: office.District || prev.district,
        state: office.State || prev.state,
      }));
      setErrors((prev) => {
        const next = { ...prev };
        delete next.city;
        delete next.district;
        delete next.state;
        return next;
      });
      setPinLookupMessage(
        offices.length > 1
          ? `Location filled from ${office.Name}. Please verify locality and city.`
          : "Locality, city, district and state filled. Please verify before saving."
      );
    } catch {
      if (requestId === pinLookupRequest.current) {
        setPinLookupMessage("Could not fetch PIN details. Please enter location manually.");
      }
    } finally {
      if (requestId === pinLookupRequest.current) setPinLookupBusy(false);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (pinLookupBusy) {
      setSubmitError("Please wait for PIN code lookup to finish.");
      return;
    }
    const validation = validateAddressForm(form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSubmitError("Please review the highlighted fields before saving.");
      return;
    }

    setSaving(true);
    setSubmitError("");
    try {
      saveBuyerAddress(form, editId || undefined);
      const suffix = guestMode ? "?guest=1" : "";
      if (returnTo === "payment") {
        router.replace(`/buyer/payment-method${suffix}`);
      } else {
        router.replace(`/buyer/delivery-address${suffix}`);
      }
    } catch (err: any) {
      setSubmitError(err?.message || "Unable to save address.");
      setSaving(false);
    }
  };

  return (
    <div className="sg-home-viewport">
      <div className="sg-home-shell sg-ck-shell no-footer">
        <CheckoutStepperHeader
          title={editId ? "Edit Address" : "Add Address"}
          currentStep={2}
          variant="flow"
          guestMode={guestMode}
        />

        <form className="sg-ck-form-scroll" onSubmit={handleSave} noValidate>
          {submitError && <div className="sg-ck-form-error-banner">{submitError}</div>}

          <div className="sg-ck-field-wrap">
            <label htmlFor="addr-name" className="sg-ck-float-label">
              Name <span className="sg-ck-req-star">*</span>
            </label>
            <input
              id="addr-name"
              type="text"
              className={`sg-ck-input ${errors.fullName ? "error" : ""}`}
              value={form.fullName}
              onChange={(e) => setField("fullName", e.target.value)}
              placeholder="Enter recipient / buyer name"
            />
            {errors.fullName && <span className="sg-ck-field-err">{errors.fullName}</span>}
          </div>

          <div className="sg-ck-field-wrap">
            <label htmlFor="addr-phone" className="sg-ck-float-label">
              Phone <span className="sg-ck-req-star">*</span>
            </label>
            <input
              id="addr-phone"
              type="tel"
              maxLength={16}
              className={`sg-ck-input ${errors.phone ? "error" : ""}`}
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value)}
              placeholder="+91 9876543210"
            />
            {errors.phone && <span className="sg-ck-field-err">{errors.phone}</span>}
          </div>

          <div className="sg-ck-field-wrap">
            <label htmlFor="addr-line" className="sg-ck-float-label">
              Address <span className="sg-ck-req-star">*</span>
            </label>
            <textarea
              id="addr-line"
              rows={2}
              className={`sg-ck-input sg-ck-textarea ${errors.addressLine ? "error" : ""}`}
              value={form.addressLine}
              onChange={(e) => setField("addressLine", e.target.value)}
              placeholder="Building, Street, Industrial Area"
            />
            {errors.addressLine && <span className="sg-ck-field-err">{errors.addressLine}</span>}
          </div>

          <div className="sg-ck-two-col">
            <div className="sg-ck-field-wrap">
              <label htmlFor="addr-pincode" className="sg-ck-float-label">
                Pincode <span className="sg-ck-req-star">*</span>
              </label>
              <input
                id="addr-pincode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                className={`sg-ck-input ${errors.pincode ? "error" : ""}`}
                value={form.pincode}
                onChange={(e) => void handlePincodeChange(e.target.value)}
                placeholder="6-digit pincode"
              />
              {errors.pincode && <span className="sg-ck-field-err">{errors.pincode}</span>}
              {pinLookupBusy && (
                <p className="sg-ck-pin-msg">Finding locality, city, district and state...</p>
              )}
              {!pinLookupBusy && pinLookupMessage && (
                <p className="sg-ck-pin-msg">{pinLookupMessage}</p>
              )}
            </div>

            <div className="sg-ck-field-wrap">
              <label htmlFor="addr-locality" className="sg-ck-float-label">
                Locality
              </label>
              <input
                id="addr-locality"
                type="text"
                className="sg-ck-input"
                value={form.locality}
                onChange={(e) => setField("locality", e.target.value)}
                placeholder="Area / Sector"
              />
            </div>
          </div>

          <div className="sg-ck-field-wrap">
            <label htmlFor="addr-city" className="sg-ck-float-label">
              City <span className="sg-ck-req-star">*</span>
            </label>
            <input
              id="addr-city"
              type="text"
              className={`sg-ck-input ${errors.city ? "error" : ""}`}
              value={form.city}
              onChange={(e) => setField("city", e.target.value)}
              placeholder="Enter city"
            />
            {errors.city && <span className="sg-ck-field-err">{errors.city}</span>}
          </div>

          <div className="sg-ck-two-col">
            <div className="sg-ck-field-wrap">
              <label htmlFor="addr-district" className="sg-ck-float-label">
                District <span className="sg-ck-req-star">*</span>
              </label>
              <input
                id="addr-district"
                type="text"
                className={`sg-ck-input ${errors.district ? "error" : ""}`}
                value={form.district}
                onChange={(e) => setField("district", e.target.value)}
                placeholder="Enter district"
              />
              {errors.district && <span className="sg-ck-field-err">{errors.district}</span>}
            </div>

            <div className="sg-ck-field-wrap">
              <label htmlFor="addr-state" className="sg-ck-float-label">
                State <span className="sg-ck-req-star">*</span>
              </label>
              <input
                id="addr-state"
                type="text"
                className={`sg-ck-input ${errors.state ? "error" : ""}`}
                value={form.state}
                onChange={(e) => setField("state", e.target.value)}
                placeholder="Enter state"
              />
              {errors.state && <span className="sg-ck-field-err">{errors.state}</span>}
            </div>
          </div>

          <label className="sg-ck-switch-row">
            <button
              type="button"
              role="switch"
              aria-checked={form.isDefault}
              className={`sg-ck-switch-track ${form.isDefault ? "on" : ""}`}
              onClick={() => setField("isDefault", !form.isDefault)}
            >
              <span className="sg-ck-switch-thumb" />
            </button>
            <span style={{ fontSize: 13.5, fontWeight: 600, color: "#111827" }}>
              Mark as Default
            </span>
          </label>

          <button type="submit" className="sg-ck-save-addr-btn" disabled={saving}>
            {saving ? "Saving Address..." : "Save Address"}
          </button>

          <div style={{ margin: "6px -16px 0" }}>
            <TrustSecurityBanner />
          </div>
        </form>
      </div>
    </div>
  );
}
