import { Suspense } from "react";
import BuyerCartPage from "@/components/marketplace/BuyerCartPage";

export default function BuyerCartRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#FDFCF8" }} />}>
      <BuyerCartPage />
    </Suspense>
  );
}
