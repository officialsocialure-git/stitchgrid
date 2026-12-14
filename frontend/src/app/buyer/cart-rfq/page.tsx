import { Suspense } from "react";
import BuyerCartRfqPage from "@/components/marketplace/BuyerCartRfqPage";

export default function BuyerCartRfqRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#f3f4f8" }} />}>
      <BuyerCartRfqPage />
    </Suspense>
  );
}
