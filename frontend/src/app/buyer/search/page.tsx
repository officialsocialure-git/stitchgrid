import { Suspense } from "react";
import BuyerSearchDiscoveryPage from "@/components/marketplace/BuyerSearchDiscoveryPage";

export default function BuyerSearchRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#FDFCF8" }} />}>
      <BuyerSearchDiscoveryPage />
    </Suspense>
  );
}
