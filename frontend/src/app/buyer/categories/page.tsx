import { Suspense } from "react";
import BuyerCategoriesPage from "@/components/marketplace/BuyerCategoriesPage";

export default function BuyerCategoriesRoutePage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#f3f4f8" }} />}>
      <BuyerCategoriesPage />
    </Suspense>
  );
}
