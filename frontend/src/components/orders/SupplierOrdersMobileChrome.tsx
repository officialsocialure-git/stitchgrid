"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { AppNotification } from "@/hooks/useNotifications";
import { SupplierConstantMobileHeader } from "@/components/supplier/SupplierConstantMobileHeader";
import { NotificationsModal } from "@/components/supplier/SupplierProfileSubpanels";

export function SupplierOrdersMobileHeader({
  title,
  subtitle,
  unreadCount = 0,
  pillBack = false,
  onOpenNotifications,
}: {
  title: string;
  subtitle: string;
  unreadCount?: number;
  pillBack?: boolean;
  onOpenNotifications: () => void;
}) {
  const router = useRouter();

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-[#E9DCCB]/75">
      <SupplierConstantMobileHeader
        unreadCount={unreadCount}
        onOpenNotifications={onOpenNotifications}
      />

      <div className="flex items-start gap-2.5 px-4 pt-1 pb-3">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label={`Back from ${title}`}
          className={`flex shrink-0 items-center justify-center text-[#17181C] active:opacity-75 ${
            pillBack
              ? "h-10 w-10 rounded-[12px] bg-[#FDF6EA] border border-[#F8E0C8]"
              : "h-10 w-10 rounded-[12px] active:bg-[#FDF6EA]"
          }`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
            <path
              d="M20 11H7.83L13.42 5.41L12 4L4 12L12 20L13.41 18.59L7.83 13H20V11Z"
              fill="#17181C"
            />
          </svg>
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[18px] font-semibold leading-[1.25] tracking-[-0.015em] text-[#17181C] truncate">
            {title}
          </h1>
          <p className="mt-0.5 text-[12.5px] leading-[18px] text-[#5C5852]">{subtitle}</p>
        </div>
      </div>
    </header>
  );
}

export function SupplierOrdersSearchBar({
  search,
  onChangeSearch,
  placeholder,
  onPressFilter,
  filterActive = false,
  filterIcon = "funnel",
}: {
  search: string;
  onChangeSearch: (v: string) => void;
  placeholder: string;
  onPressFilter: () => void;
  filterActive?: boolean;
  filterIcon?: "funnel" | "tune";
}) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex min-h-[44px] flex-1 items-center gap-2 rounded-[12px] border border-[#E9DCCB] bg-white px-3">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M15.5 14H14.71L14.43 13.73C15.41 12.59 16 11.11 16 9.5C16 5.91 13.09 3 9.5 3C5.91 3 3 5.91 3 9.5C3 13.09 5.91 16 9.5 16C11.11 16 12.59 15.41 13.73 14.43L14 14.71V15.5L19 20.49L20.49 19L15.5 14ZM9.5 14C7.01 14 5 11.99 5 9.5C5 7.01 7.01 5 9.5 5C11.99 5 14 7.01 14 9.5C14 11.99 11.99 14 9.5 14Z"
            fill="#5C5852"
          />
        </svg>
        <input
          type="search"
          value={search}
          onChange={(e) => onChangeSearch(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-9 w-full min-w-0 bg-transparent text-[13.5px] text-[#17181C] outline-none placeholder:text-[#8F877D]"
        />
        {search.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeSearch("")}
            aria-label="Clear search"
            className="text-[#8F877D] active:opacity-70"
          >
            <svg viewBox="0 0 24 24" className="h-[17px] w-[17px]" fill="none" aria-hidden="true">
              <path
                d="M12 2C6.47 2 2 6.47 2 12C2 17.53 6.47 22 12 22C17.53 22 22 17.53 22 12C22 6.47 17.53 2 12 2ZM17 15.59L15.59 17L12 13.41L8.41 17L7 15.59L10.59 12L7 8.41L8.41 7L12 10.59L15.59 7L17 8.41L13.41 12L17 15.59Z"
                fill="currentColor"
              />
            </svg>
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={onPressFilter}
        aria-label="Filter or sort orders"
        className={`relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-[12px] border border-[#F8E0C8] bg-[#FDF6EA] active:opacity-80`}
      >
        {filterIcon === "tune" ? (
          <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" aria-hidden="true">
            <path
              d="M3 17V19H9V17H3ZM3 5V7H13V5H3ZM13 21V19H21V17H13V15H11V21H13ZM7 9V11H3V13H7V15H9V9H7ZM21 13V11H11V13H21ZM15 9H17V7H21V5H17V3H15V9Z"
              fill="#D68B0E"
            />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-[21px] w-[21px]" fill="none" aria-hidden="true">
            <path
              d="M14 12V19.88C14.04 20.18 13.94 20.5 13.71 20.71C13.32 21.1 12.69 21.1 12.3 20.71L10.29 18.7C10.06 18.47 9.96 18.16 10 17.87V12H9.97L4.21 4.62C3.87 4.19 3.95 3.56 4.38 3.22C4.57 3.08 4.78 3 5 3H19C19.22 3 19.43 3.08 19.62 3.22C20.05 3.56 20.13 4.19 19.79 4.62L14.03 12H14ZM7.04 5L11.99 11.34L16.96 5H7.04Z"
              fill="#D68B0E"
            />
          </svg>
        )}
        {filterActive && (
          <span className="absolute right-[7px] top-[7px] h-[7px] w-[7px] rounded-full bg-[#D68B0E]" />
        )}
      </button>
    </div>
  );
}

export function SupplierNotificationsSheet({
  visible,
  notifications,
  loading,
  onClose,
  onMarkRead,
  onClearAll,
}: {
  visible: boolean;
  notifications: AppNotification[];
  loading: boolean;
  onClose: () => void;
  onMarkRead: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
}) {
  return (
    <NotificationsModal
      visible={visible}
      notifications={notifications}
      loading={loading}
      onClose={onClose}
      onMarkRead={onMarkRead}
      onClearAll={onClearAll}
    />
  );
}

export function FallbackGarmentIcon({ size = 30 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      style={{ width: size, height: size }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M16 4H13.5C13.5 4.83 12.83 5.5 12 5.5C11.17 5.5 10.5 4.83 10.5 4H8L2 7L3.5 11L6 9.5V20H18V9.5L20.5 11L22 7L16 4ZM16 18H8V7.8L6.1 8.95L5.2 6.75L8.35 5.18C8.93 6.26 10.35 7 12 7C13.65 7 15.07 6.26 15.65 5.18L18.8 6.75L17.9 8.95L16 7.8V18Z"
        fill="#D68B0E"
      />
    </svg>
  );
}
