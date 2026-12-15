import React, { Suspense } from "react";
import BuyerToShipPage from "@/components/marketplace/BuyerToShipPage";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FDFCF8]" />}>
      <BuyerToShipPage />
    </Suspense>
  );
}
