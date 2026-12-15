import React, { Suspense } from "react";
import BuyerToReceivePage from "@/components/marketplace/BuyerToReceivePage";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <BuyerToReceivePage />
    </Suspense>
  );
}
