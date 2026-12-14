import { Suspense } from "react";
import BuyerWishlistPage from "@/components/marketplace/BuyerWishlistPage";
import "../wishlist.css";

export default function BuyerWishlistRoute() {
  return (
    <Suspense fallback={<main style={{ minHeight: "100dvh", background: "#fff" }} />}>
      <BuyerWishlistPage />
    </Suspense>
  );
}
