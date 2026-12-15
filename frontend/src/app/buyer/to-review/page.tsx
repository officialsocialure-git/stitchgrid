import React, { Suspense } from "react";
import BuyerToReviewPage from "@/components/marketplace/BuyerToReviewPage";

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <BuyerToReviewPage />
    </Suspense>
  );
}
