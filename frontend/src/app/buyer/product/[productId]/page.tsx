import { Suspense } from "react";
import BuyerProductDetailsPage from "@/components/marketplace/BuyerProductDetailsPage";

export default async function BuyerProductDetailAliasRoute({
  params,
}: {
  params: Promise<{ productId: string }>;
}) {
  const { productId } = await params;
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#f3f4f8" }} />}>
      <BuyerProductDetailsPage productId={productId} />
    </Suspense>
  );
}
