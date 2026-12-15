import { Suspense } from "react";
import GuestMarketplace from "@/components/marketplace/GuestMarketplace";

export default function BuyerGuestProductsPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#FDFCF8" }} />}>
      <GuestMarketplace />
    </Suspense>
  );
}
