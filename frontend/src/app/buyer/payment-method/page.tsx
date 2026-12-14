import { Suspense } from "react";
import BuyerPaymentMethodPage from "@/components/marketplace/BuyerPaymentMethodPage";

export default function BuyerPaymentMethodRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#f3f4f8" }} />}>
      <BuyerPaymentMethodPage />
    </Suspense>
  );
}
