import { Suspense } from "react";
import BuyerAddAddressPage from "@/components/marketplace/BuyerAddAddressPage";

export default function BuyerAddAddressRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#FDFCF8" }} />}>
      <BuyerAddAddressPage />
    </Suspense>
  );
}
