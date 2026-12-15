import { Suspense } from "react";
import BuyerNotificationsPage from "@/components/marketplace/BuyerNotificationsPage";
import "../notifications.css";

export default function BuyerNotificationsRoute() {
  return (
    <Suspense fallback={<main style={{ minHeight: "100dvh", background: "#F5F6FA" }} />}>
      <BuyerNotificationsPage />
    </Suspense>
  );
}
