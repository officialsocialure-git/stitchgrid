"use client";

import React from "react";

const PRIMARY = "#D68B0E";
const GOLD_SPARK = "#F59E0B";

export function HeaderBellIcon({ className = "w-[25px] h-[25px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.5C11.17 2.5 10.5 3.17 10.5 4V4.68C7.64 5.36 6 7.92 6 11V16L4 18V19H20V18L18 16V11C18 7.92 16.36 5.36 13.5 4.68V4C13.5 3.17 12.83 2.5 12 2.5ZM16 11V17H8V11C8 8.52 9.51 6.5 12 6.5C14.49 6.5 16 8.52 16 11ZM10 20C10 21.1 10.9 22 12 22C13.1 22 14 21.1 14 20H10Z"
        fill={PRIMARY}
      />
    </svg>
  );
}

export function OrderShortcutIcon({
  stageKey,
}: {
  stageKey: "new" | "in-production" | "to-ship" | "shipped" | "returns";
}) {
  switch (stageKey) {
    case "new":
      // tray-arrow-down
      return (
        <svg viewBox="0 0 24 24" className="w-[23px] h-[23px]" fill="none" aria-hidden="true">
          <path
            d="M4 14H6V18H18V14H20V18C20 19.1 19.1 20 18 20H6C4.9 20 4 19.1 4 18V14ZM11 4H13V12.17L16.24 8.93L17.66 10.34L12 16L6.34 10.34L7.76 8.93L11 12.17V4Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "in-production":
      // factory silhouette
      return (
        <svg viewBox="0 0 24 24" className="w-[23px] h-[23px]" fill="none" aria-hidden="true">
          <path
            d="M2 22V10L8 13V10L14 13V10L17 11.5L18 3H21L22 13V22H2ZM7 18H9V16H7V18ZM11 18H13V16H11V18ZM15 18H17V16H15V18Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "to-ship":
      // cube-outline
      return (
        <svg viewBox="0 0 24 24" className="w-[23px] h-[23px]" fill="none" aria-hidden="true">
          <path
            d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "shipped":
      // truck-outline
      return (
        <svg viewBox="0 0 24 24" className="w-[24px] h-[24px]" fill="none" aria-hidden="true">
          <path
            d="M3 5C1.9 5 1 5.9 1 7V17H3C3 18.66 4.34 20 6 20C7.66 20 9 18.66 9 17H15C15 18.66 16.34 20 18 20C19.66 20 21 18.66 21 17H23V12L20 8H16V5H3ZM3 7H14V15H8.5C8 14.39 7.06 14 6 14C4.94 14 4 14.39 3.5 15H3V7ZM16 10H19L21 12.6V15H20.5C20 14.39 19.06 14 18 14C16.94 14 16 14.39 15.5 15H16V10ZM6 15.5C6.83 15.5 7.5 16.17 7.5 17C7.5 17.83 6.83 18.5 6 18.5C5.17 18.5 4.5 17.83 4.5 17C4.5 16.17 5.17 15.5 6 15.5ZM18 15.5C18.83 15.5 19.5 16.17 19.5 17C19.5 17.83 18.83 18.5 18 18.5C17.17 18.5 16.5 17.83 16.5 17C16.5 16.17 17.17 15.5 18 15.5Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "returns":
      // cached (two circular arrows)
      return (
        <svg viewBox="0 0 24 24" className="w-[23px] h-[23px]" fill="none" aria-hidden="true">
          <path
            d="M19 8L15 12H18C18 15.31 15.31 18 12 18C10.99 18 10.03 17.75 9.2 17.3L7.74 18.76C8.97 19.54 10.43 20 12 20C16.42 20 20 16.42 20 12H23L19 8ZM6 12C6 8.69 8.69 6 12 6C13.01 6 13.97 6.25 14.8 6.7L16.26 5.24C15.03 4.46 13.57 4 12 4C7.58 4 4 7.58 4 12H1L5 16L9 12H6Z"
            fill={PRIMARY}
          />
        </svg>
      );
  }
}

export function WorkspaceShortcutIcon({
  iconType,
}: {
  iconType:
    | "rfqs"
    | "offers"
    | "payments"
    | "samples"
    | "chats"
    | "factory-settings"
    | "photos"
    | "reels"
    | "certifications"
    | "trendy-collection"
    | "viral-trends";
}) {
  switch (iconType) {
    case "rfqs":
      // clipboard-text-outline
      return (
        <svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="none" aria-hidden="true">
          <path
            d="M19 3H14.82C14.4 1.84 13.3 1 12 1C10.7 1 9.6 1.84 9.18 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3ZM12 3C12.55 3 13 3.45 13 4C13 4.55 12.55 5 12 5C11.45 5 11 4.55 11 4C11 3.45 11.45 3 12 3ZM19 19H5V5H7V7H17V5H19V19ZM7 11H17V13H7V11ZM7 15H14V17H7V15ZM7 9H17V10H7V9Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "offers":
      // brightness-percent
      return (
        <svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="none" aria-hidden="true">
          <path
            d="M12 1.5L14.8 4.3H18.7V8.2L21.5 11V13L18.7 15.8V19.7H14.8L12 22.5L9.2 19.7H5.3V15.8L2.5 13V11L5.3 8.2V4.3H9.2L12 1.5ZM9.2 7.8C8.3 7.8 7.6 8.5 7.6 9.4C7.6 10.3 8.3 11 9.2 11C10.1 11 10.8 10.3 10.8 9.4C10.8 8.5 10.1 7.8 9.2 7.8ZM14.8 13C13.9 13 13.2 13.7 13.2 14.6C13.2 15.5 13.9 16.2 14.8 16.2C15.7 16.2 16.4 15.5 16.4 14.6C16.4 13.7 15.7 13 14.8 13ZM15.2 7.5L7.5 15.2L8.8 16.5L16.5 8.8L15.2 7.5Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "payments":
      // wallet
      return (
        <svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="none" aria-hidden="true">
          <path
            d="M21 7.28V5C21 3.9 20.1 3 19 3H5C3.89 3 3 3.9 3 5V19C3 20.1 3.89 21 5 21H19C20.1 21 21 20.1 21 19V16.72C21.59 16.37 22 15.74 22 15V9C22 8.26 21.59 7.63 21 7.28ZM20 9V15H13V9H20ZM16 13.2C16.66 13.2 17.2 12.66 17.2 12C17.2 11.34 16.66 10.8 16 10.8C15.34 10.8 14.8 11.34 14.8 12C14.8 12.66 15.34 13.2 16 13.2Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "samples":
      // hanger + small star centered at bottom
      return (
        <div className="relative flex h-[36px] w-[38px] items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-[31px] h-[31px]" fill="none" aria-hidden="true">
            <path
              d="M12 4.5C10.9 4.5 10 5.4 10 6.5H8.5C8.5 4.57 10.07 3 12 3C13.93 3 15.5 4.57 15.5 6.5C15.5 7.95 14.61 9.1 13.3 9.72L21.1 15.54C21.67 15.96 22 16.63 22 17.34V18.5C22 19.33 21.33 20 20.5 20H3.5C2.67 20 2 19.33 2 18.5V17.34C2 16.63 2.33 15.96 2.9 15.54L11.25 9.31V8.42C12.71 8.22 13.9 7.49 13.9 6.5C13.9 5.4 13.05 4.5 12 4.5ZM12 10.8L4.2 16.62C4.07 16.71 4 16.86 4 17.02V18H20V17.02C20 16.86 19.93 16.71 19.8 16.62L12 10.8Z"
              fill={PRIMARY}
            />
            <path
              d="M12 13.4L13.1 15.6L15.5 15.95L13.75 17.65L14.16 20.05L12 18.92L9.84 20.05L10.25 17.65L8.5 15.95L10.9 15.6L12 13.4Z"
              fill={GOLD_SPARK}
            />
          </svg>
        </div>
      );
    case "chats":
      // forum
      return (
        <svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="none" aria-hidden="true">
          <path
            d="M21 6H19V15H6V17C6 17.55 6.45 18 7 18H18L22 22V7C22 6.45 21.55 6 21 6ZM17 12V3C17 2.45 16.55 2 16 2H3C2.45 2 2 2.45 2 3V17L6 13H16C16.55 13 17 12.55 17 12Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "factory-settings":
      // cog
      return (
        <svg viewBox="0 0 24 24" className="w-[31px] h-[31px]" fill="none" aria-hidden="true">
          <path
            d="M19.14 12.94C19.18 12.64 19.2 12.32 19.2 12C19.2 11.68 19.18 11.36 19.13 11.06L21.16 9.48C21.34 9.34 21.39 9.07 21.28 8.87L19.36 5.55C19.24 5.33 18.99 5.26 18.77 5.33L16.38 6.29C15.88 5.91 15.35 5.59 14.76 5.35L14.4 2.81C14.36 2.57 14.16 2.4 13.92 2.4H10.08C9.84 2.4 9.64 2.57 9.6 2.81L9.24 5.35C8.65 5.59 8.11 5.92 7.62 6.29L5.23 5.33C5 5.25 4.76 5.33 4.64 5.55L2.72 8.87C2.6 9.08 2.66 9.34 2.84 9.48L4.87 11.06C4.82 11.36 4.8 11.69 4.8 12C4.8 12.31 4.82 12.64 4.87 12.94L2.84 14.52C2.66 14.66 2.61 14.93 2.72 15.13L4.64 18.45C4.76 18.67 5.01 18.74 5.23 18.67L7.62 17.71C8.12 18.09 8.65 18.41 9.24 18.65L9.6 21.19C9.64 21.43 9.84 21.6 10.08 21.6H13.92C14.16 21.6 14.36 21.43 14.4 21.19L14.76 18.65C15.35 18.41 15.89 18.09 16.38 17.71L18.77 18.67C19 18.75 19.24 18.67 19.36 18.45L21.28 15.13C21.4 14.91 21.34 14.66 21.16 14.52L19.14 12.94ZM12 15.6C10.02 15.6 8.4 13.98 8.4 12C8.4 10.02 10.02 8.4 12 8.4C13.98 8.4 15.6 10.02 15.6 12C15.6 13.98 13.98 15.6 12 15.6Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "photos":
      // image-multiple
      return (
        <svg viewBox="0 0 24 24" className="w-[29px] h-[29px]" fill="none" aria-hidden="true">
          <path
            d="M22 16V4C22 2.9 21.1 2 20 2H8C6.9 2 6 2.9 6 4V16C6 17.1 6.9 18 8 18H20C21.1 18 22 17.1 22 16ZM11 12L13.03 14.71L16 11L20 16H8L11 12ZM2 6V20C2 21.1 2.9 22 4 22H18V20H4V6H2Z"
            fill={PRIMARY}
          />
        </svg>
      );
    case "reels":
      // cellphone-play + top-right star-four-points
      return (
        <div className="relative flex h-[36px] w-[38px] items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-[30px] h-[30px]" fill="none" aria-hidden="true">
            <path
              d="M17 1H7C5.9 1 5 1.9 5 3V21C5 22.1 5.9 23 7 23H17C18.1 23 19 22.1 19 21V3C19 1.9 18.1 1 17 1ZM17 19H7V5H17V19ZM10 15.5L15 12L10 8.5V15.5Z"
              fill={PRIMARY}
            />
          </svg>
          <svg
            viewBox="0 0 24 24"
            className="absolute right-[2px] top-[2px] h-[13px] w-[13px]"
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" fill={GOLD_SPARK} />
          </svg>
        </div>
      );
    case "certifications":
      // certificate-outline + check-decagram
      return (
        <div className="relative flex h-[36px] w-[38px] items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-[31px] h-[31px]" fill="none" aria-hidden="true">
            <path
              d="M4 4C2.9 4 2 4.9 2 6V16C2 17.1 2.9 18 4 18H13.2L15 16H4V6H20V13.5L22 15.5V6C22 4.9 21.1 4 20 4H4ZM6 8H13V10H6V8ZM6 11H11V13H6V11ZM16.5 14C14.57 14 13 12.43 13 10.5C13 8.57 14.57 7 16.5 7C18.43 7 20 8.57 20 10.5C20 12.43 18.43 14 16.5 14Z"
              fill={PRIMARY}
            />
          </svg>
          <svg
            viewBox="0 0 24 24"
            className="absolute bottom-[2px] right-[3px] h-[14px] w-[14px]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M23 12L20.56 9.21L20.9 5.52L17.29 4.7L15.4 1.5L12 2.96L8.6 1.5L6.71 4.69L3.1 5.5L3.44 9.2L1 12L3.44 14.79L3.1 18.49L6.71 19.31L8.6 22.5L12 21.03L15.4 22.49L17.29 19.3L20.9 18.48L20.56 14.79L23 12ZM10.09 16.72L6.29 12.91L7.77 11.43L10.09 13.76L15.94 7.89L17.42 9.37L10.09 16.72Z"
              fill={GOLD_SPARK}
            />
          </svg>
        </div>
      );
    case "trendy-collection":
      // crown
      return (
        <svg viewBox="0 0 24 24" className="w-[32px] h-[32px]" fill="none" aria-hidden="true">
          <path d="M5 16L3 5L8.5 10L12 4L15.5 10L21 5L19 16H5ZM19 19C19 19.55 18.55 20 18 20H6C5.45 20 5 19.55 5 19V18H19V19Z" fill={GOLD_SPARK} />
        </svg>
      );
    case "viral-trends":
      // trending-up + fire flame at bottom-left
      return (
        <div className="relative flex h-[36px] w-[38px] items-center justify-center">
          <svg viewBox="0 0 24 24" className="w-[31px] h-[31px]" fill="none" aria-hidden="true">
            <path
              d="M16 6L18.29 8.29L13.41 13.17L9.41 9.17L2 16.59L3.41 18L9.41 12L13.41 16L19.71 9.71L22 12V6H16Z"
              fill={PRIMARY}
            />
          </svg>
          <svg
            viewBox="0 0 24 24"
            className="absolute bottom-[2px] left-[7px] h-[16px] w-[16px]"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M13.5 0.67C13.5 0.67 14.24 3.32 14.24 5.47C14.24 7.53 12.89 9.2 10.83 9.2C8.76 9.2 7.2 7.53 7.2 5.47L7.23 5.11C5.21 7.51 4 10.62 4 14C4 18.42 7.58 22 12 22C16.42 22 20 18.42 20 14C20 8.6 17.41 3.8 13.5 0.67ZM11.71 19C9.93 19 8.49 17.6 8.49 15.86C8.49 14.24 9.54 13.1 11.3 12.74C13.07 12.38 14.9 11.53 15.92 10.16C16.31 11.45 16.51 12.81 16.51 14.2C16.51 16.85 14.36 19 11.71 19Z"
              fill={GOLD_SPARK}
            />
          </svg>
        </div>
      );
  }
}

export function BusinessSetupIcon({ type }: { type: "categories" | "reviews" }) {
  if (type === "categories") {
    // layers icon
    return (
      <svg viewBox="0 0 24 24" className="w-[28px] h-[28px]" fill="none" aria-hidden="true">
        <path
          d="M12 16L19.36 10.27L21 9L12 2L3 9L4.63 10.27L12 16ZM12 18.54L4.62 12.81L3 14.07L12 21.07L21 14.07L19.37 12.8L12 18.54Z"
          fill={PRIMARY}
        />
      </svg>
    );
  }
  // message-star-outline
  return (
    <svg viewBox="0 0 24 24" className="w-[28px] h-[28px]" fill="none" aria-hidden="true">
      <path
        d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM20 16H5.17L4 17.17V4H20V16ZM12 6L13.12 8.6L15.9 8.83L13.78 10.67L14.41 13.4L12 11.95L9.59 13.4L10.22 10.67L8.1 8.83L10.88 8.6L12 6Z"
        fill={PRIMARY}
      />
    </svg>
  );
}

export function LegalRowIcon({ type }: { type: "help" | "terms" | "privacy" }) {
  if (type === "help") {
    // headphones
    return (
      <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="none" aria-hidden="true">
        <path
          d="M12 3C7.03 3 3 7.03 3 12V19C3 20.1 3.9 21 5 21H8C8.55 21 9 20.55 9 20V14C9 13.45 8.55 13 8 13H5V12C5 8.13 8.13 5 12 5C15.87 5 19 8.13 19 12V13H16C15.45 13 15 13.45 15 14V20C15 20.55 15.45 21 16 21H19C20.1 21 21 20.1 21 19V12C21 7.03 16.97 3 12 3Z"
          fill={PRIMARY}
        />
      </svg>
    );
  }
  if (type === "terms") {
    // file-document-outline
    return (
      <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="none" aria-hidden="true">
        <path
          d="M14 2H6C4.9 2 4 2.9 4 4V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V8L14 2ZM18 20H6V4H13V9H18V20ZM8 12H16V14H8V12ZM8 16H14V18H8V16Z"
          fill={PRIMARY}
        />
      </svg>
    );
  }
  // lock-outline
  return (
    <svg viewBox="0 0 24 24" className="w-[21px] h-[21px]" fill="none" aria-hidden="true">
      <path
        d="M18 8H17V6C17 3.24 14.76 1 12 1C9.24 1 7 3.24 7 6V8H6C4.9 8 4 8.9 4 10V20C4 21.1 4.9 22 6 22H18C19.1 22 20 21.1 20 20V10C20 8.9 19.1 8 18 8ZM12 17C10.9 17 10 16.1 10 15C10 13.9 10.9 13 12 13C13.1 13 14 13.9 14 15C14 16.1 13.1 17 12 17ZM15.1 8H8.9V6C8.9 4.29 10.29 2.9 12 2.9C13.71 2.9 15.1 4.29 15.1 6V8Z"
        fill={PRIMARY}
      />
    </svg>
  );
}

export function SupplierBottomTabIcon({
  tabKey,
  active,
}: {
  tabKey: "home" | "offers" | "orders" | "chats" | "profile";
  active: boolean;
}) {
  const color = active ? PRIMARY : "#17181C";
  switch (tabKey) {
    case "home":
      return active ? (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path d="M10 20V14H14V20H19V12H22L12 3L2 12H5V20H10Z" fill={color} />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M12 5.69L17 10.19V18H15V12H9V18H7V10.19L12 5.69ZM12 3L2 12H5V20H11V14H13V20H19V12H22L12 3Z"
            fill={color}
          />
        </svg>
      );
    case "offers":
      // tag-outline / tag
      return active ? (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M21.41 11.58L12.41 2.58C12.05 2.22 11.55 2 11 2H4C2.9 2 2 2.9 2 4V11C2 11.55 2.22 12.05 2.59 12.42L11.59 21.42C11.95 21.78 12.45 22 13 22C13.55 22 14.05 21.78 14.41 21.41L21.41 14.41C21.78 14.05 22 13.55 22 13C22 12.45 21.77 11.94 21.41 11.58ZM5.5 7C4.67 7 4 6.33 4 5.5C4 4.67 4.67 4 5.5 4C6.33 4 7 4.67 7 5.5C7 6.33 6.33 7 5.5 7Z"
            fill={color}
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M21.41 11.58L12.41 2.58C12.05 2.22 11.55 2 11 2H4C2.9 2 2 2.9 2 4V11C2 11.55 2.22 12.05 2.59 12.42L11.59 21.42C11.95 21.78 12.45 22 13 22C13.55 22 14.05 21.78 14.41 21.41L21.41 14.41C21.78 14.05 22 13.55 22 13C22 12.45 21.77 11.94 21.41 11.58ZM13 20.01L4 11V4H11V4L20 13L13 20.01ZM6.5 5.5C5.67 5.5 5 6.17 5 7C5 7.83 5.67 8.5 6.5 8.5C7.33 8.5 8 7.83 8 7C8 6.17 7.33 5.5 6.5 5.5Z"
            fill={color}
          />
        </svg>
      );
    case "orders":
      // 3D cube package-variant-closed
      return (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M12 2L20.5 6.9V17.1L12 22L3.5 17.1V6.9L12 2ZM12 4.3L5.6 8L12 11.7L18.4 8L12 4.3ZM5.5 10.2V15.9L11 19.1V13.4L5.5 10.2ZM13 19.1L18.5 15.9V10.2L13 13.4V19.1Z"
            fill={color}
          />
        </svg>
      );
    case "chats":
      // message-text-outline / message-text
      return active ? (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM18 14H6V12H18V14ZM18 11H6V9H18V11ZM18 8H6V6H18V8Z"
            fill={color}
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M20 2H4C2.9 2 2 2.9 2 4V22L6 18H20C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2ZM20 16H5.17L4 17.17V4H20V16ZM6 10H18V12H6V10ZM6 7H18V9H6V7ZM6 13H14V15H6V13Z"
            fill={color}
          />
        </svg>
      );
    case "profile":
      return active ? (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12ZM12 14C9.33 14 4 15.34 4 18V20H20V18C20 15.34 14.67 14 12 14Z"
            fill={color}
          />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" aria-hidden="true">
          <path
            d="M12 5.9C13.16 5.9 14.1 6.84 14.1 8C14.1 9.16 13.16 10.1 12 10.1C10.84 10.1 9.9 9.16 9.9 8C9.9 6.84 10.84 5.9 12 5.9ZM12 14.9C14.97 14.9 18.1 16.36 18.1 17V18.1H5.9V17C5.9 16.36 9.03 14.9 12 14.9ZM12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4ZM12 13C9.33 13 4 14.34 4 17V20H20V17C20 14.34 14.67 13 12 13Z"
            fill={color}
          />
        </svg>
      );
  }
}
