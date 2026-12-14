import { Suspense } from "react";
import GuestMarketplace from "@/components/marketplace/GuestMarketplace";

export default function BuyerGuestProductsPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#f3f4f8" }} />}>
      <GuestMarketplace />
    </Suspense>
  );
}
