import React, { Suspense } from "react";
import BuyerPaymentHistoryPage from "@/components/marketplace/BuyerPaymentHistoryPage";

export default function Page() {
  return <Suspense fallback={<div className="min-h-screen bg-[#F5F6FA]" />}><BuyerPaymentHistoryPage /></Suspense>;
}
