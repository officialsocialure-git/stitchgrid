import { Suspense } from "react";
import BuyerDeliveryAddressPage from "@/components/marketplace/BuyerDeliveryAddressPage";

export default function BuyerDeliveryAddressRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#f3f4f8" }} />}>
      <BuyerDeliveryAddressPage />
    </Suspense>
  );
}
