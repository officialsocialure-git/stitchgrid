import React, { Suspense } from "react";
import BuyerAccountPage from "@/components/marketplace/BuyerAccountPage";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FDFCF8]" />}>
      <BuyerAccountPage />
    </Suspense>
  );
}
