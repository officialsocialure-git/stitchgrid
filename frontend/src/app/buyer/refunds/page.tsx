import React, { Suspense } from "react";
import BuyerRefundsPage from "@/components/marketplace/BuyerRefundsPage";

export default function Page() {
  return <Suspense fallback={<div className="min-h-screen bg-white" />}><BuyerRefundsPage /></Suspense>;
}
