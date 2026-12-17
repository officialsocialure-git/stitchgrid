"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useNotifications } from "@/hooks/useNotifications";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";
import { cn } from "@/utils";
import { AdminLayout } from "./AdminLayout";
import { BuyerMobileHeader } from "@/components/marketplace/BuyerMobileHeader";
import { BuyerMobileBottomNav } from "@/components/marketplace/BuyerMobileBottomNav";
import { SupplierBottomTabIcon } from "@/components/supplier/SupplierProfileIcons";

function SupplierMobileBottomNav({ pathname }: { pathname: string }) {
  const { unreadCount } = useNotifications();
  const tabs: {
    key: "home" | "offers" | "orders" | "chats" | "profile";
    name: string;
    href: string;
  }[] = [
    { key: "home", name: "Home", href: "/dashboard" },
    { key: "offers", name: "My Offers", href: "/quotations" },
    { key: "orders", name: "Orders", href: "/orders" },
    { key: "chats", name: "Chats", href: "/messages" },
    { key: "profile", name: "Profile", href: "/settings" },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 h-16 bg-white border-t border-[#E9DCCB] z-40 flex items-center justify-around px-2 shadow-sm">
      {tabs.map((item) => {
        const isActive =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(item.href)) ||
          (item.key === "orders" &&
            ["/samples", "/production", "/payments", "/disputes"].some((p) =>
              pathname.startsWith(p)
            )) ||
          (item.key === "profile" && pathname === "/reviews");
        const showBadge = item.key === "profile" && unreadCount > 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex flex-col items-center justify-center py-1.5 px-2 rounded-xl transition-all relative",
              isActive ? "text-[#D68B0E]" : "text-[#17181C] hover:text-[#D68B0E]"
            )}
          >
            <div className="relative flex items-center justify-center">
              <SupplierBottomTabIcon tabKey={item.key} active={isActive} />
              {showBadge && (
                <span className="absolute -top-1.5 -right-2.5 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-[1.5px] border-white bg-[#D68B0E] px-1 text-[9.5px] font-extrabold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </div>
            <span
              className={cn(
                "text-[11px] tracking-tight mt-0.5",
                isActive ? "font-semibold text-[#D68B0E]" : "font-normal text-[#17181C]"
              )}
            >
              {item.name}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

function RfqCreateParamSync({
  onCreateChange,
  onOrderStageChange,
}: {
  onCreateChange: (val: boolean) => void;
  onOrderStageChange: (stage: string) => void;
}) {
  const searchParams = useSearchParams();
  const isCreate = searchParams.get("createRfq") === "1";
  const stage = searchParams.get("stage") || "";
  useEffect(() => {
    onCreateChange(isCreate);
  }, [isCreate, onCreateChange]);
  useEffect(() => {
    onOrderStageChange(stage);
  }, [stage, onOrderStageChange]);
  return null;
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { membership, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [createRfqParam, setCreateRfqParam] = useState(false);
  const [orderStageParam, setOrderStageParam] = useState("");

  const isSupplier = membership?.role === "SUPPLIER";
  const isMobileRfqCreatePage =
    !isSupplier && pathname === "/rfqs" && createRfqParam;
  const isBuyerRfqDetailsPage =
    !isSupplier && pathname.startsWith("/rfqs/") && pathname !== "/rfqs";
  const hideSupplierMobileTopbar =
    isSupplier &&
    (pathname === "/quotations" ||
      pathname === "/payments" ||
      pathname.startsWith("/settings") ||
      (pathname === "/orders" &&
        ["in-production", "to-ship", "shipped", "returns"].includes(orderStageParam)));

  useEffect(() => {
    if (!loading && typeof window !== "undefined") {
      const token = localStorage.getItem("sg_token");
      if (!token) {
        if (window.matchMedia("(max-width: 767px)").matches) {
          const dest = `${window.location.pathname}${window.location.search}`;
          router.replace(`/login?redirect=${encodeURIComponent(dest)}`);
        } else {
          router.push("/login");
        }
      }
    }
  }, [loading, router]);

  if (loading && typeof window !== "undefined" && !localStorage.getItem("sg_token")) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin"></div>
          <span className="text-xs font-mono text-secondary">Securing STITCHGRID workspace...</span>
        </div>
      </div>
    );
  }

  if (membership?.role === "ADMIN" || pathname.startsWith("/admin")) {
    return <AdminLayout>{children}</AdminLayout>;
  }

  return (
    <div className={isSupplier ? "flex min-h-screen bg-surface max-md:bg-[#FDFCF8] supplier-mobile-shell" : "flex min-h-screen bg-surface"}>
      <Suspense fallback={null}>
        <RfqCreateParamSync
          onCreateChange={setCreateRfqParam}
          onOrderStageChange={setOrderStageParam}
        />
      </Suspense>
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        {isSupplier ? (
          hideSupplierMobileTopbar ? (
            <div className="hidden md:block">
              <Topbar />
            </div>
          ) : (
            <Topbar />
          )
        ) : (
          <>
            <div className="hidden md:block">
              <Topbar />
            </div>
            {!isMobileRfqCreatePage && !isBuyerRfqDetailsPage && pathname !== "/payments" && pathname !== "/orders" && <BuyerMobileHeader fullWidth className="md:hidden" />}
          </>
        )}

        <main
          className={
            isMobileRfqCreatePage
              ? "flex-1 min-h-0 overflow-hidden p-0 md:overflow-y-auto md:p-4 md:pb-6"
              : cn(
                  "flex-1 p-4 sm:p-6 overflow-y-auto md:pb-6",
                  isSupplier
                    ? "pb-20"
                    : "pb-[calc(78px+env(safe-area-inset-bottom,0px))]"
                )
          }
        >
          {children}
        </main>

        {isMobileRfqCreatePage || isBuyerRfqDetailsPage ? null : isSupplier ? (
          <SupplierMobileBottomNav pathname={pathname} />
        ) : (
          <BuyerMobileBottomNav fullWidth className="md:hidden" />
        )}
      </div>
    </div>
  );
}

