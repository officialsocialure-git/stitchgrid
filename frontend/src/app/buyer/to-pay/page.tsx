import React, { Suspense } from "react";
import BuyerToPayPage from "@/components/marketplace/BuyerToPayPage";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FDFCF8]" />}>
      <BuyerToPayPage />
    </Suspense>
  );
}
