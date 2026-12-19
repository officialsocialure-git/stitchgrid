# STITCHGRID — Complete A-to-Z System Architecture & Business Flow

> **Purpose:** Owner-ready, end-to-end guide explaining how the **Backend (`backend/`)**, **Admin & Web Frontend (`frontend/`)**, and **Mobile App (`mobile-app/`)** work together across every business stage of STITCHGRID.

---

## 1. Executive Summary (Owner Pitch)

**STITCHGRID** is a B2B garment, fabric, trims, and sampling manufacturing network that connects **Buyers** (brands/importers) with **Verified Suppliers** (factories, mills, job-work units) while giving the **Platform Owner / Admin** complete moderation, verification, payment oversight, and dispute control.

| Layer | Folder | Technology Stack | Primary Users |
| :--- | :--- | :--- | :--- |
| **Mobile App** | `mobile-app/` | Expo (~58), React Native, Expo Router, `expo-secure-store`, `socket.io-client`, `expo-video`, `expo-location` | **Buyers & Suppliers** |
| **Admin & Web Portal** | `frontend/` | Next.js 15 (App Router), React 19, Tailwind CSS, `socket.io-client` | **Platform Admin (`/admin/*`)** & Web Buyers/Suppliers |
| **Central Backend** | `backend/` | Node.js, Express 5, TypeScript, Prisma ORM, MySQL / TiDB, Redis (`ioredis`), Socket.IO, Razorpay, Cloudinary | Serves both Mobile App & Web Frontend |

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        MA["Mobile App (Expo / React Native)\nBuyers & Suppliers"]
        WA["Web Admin Console (/admin/*)\nPlatform Owner & Admins"]
        WD["Web Dashboard (/dashboard)\nWeb Buyers & Suppliers"]
    end

    subgraph Backend["Central Backend API (Node.js + Express 5 + TypeScript)"]
        API["REST API (/api/*)\nAuth, Marketplace, Workflow, Payments, Admin"]
        WS["Socket.IO Realtime Server\nRooms: public:marketplace, user, org, role"]
        CACHE["Cache Layer (Redis + Memory Fallback)"]
    end

    subgraph DataAndServices["Database & External Services"]
        DB[("MySQL / TiDB Database\n(Prisma ORM)")]
        CLD["Cloudinary\nImages, PDFs & Supplier Reels"]
        RZP["Razorpay Gateway\nCheckout, Verification, Webhooks, Refunds"]
        GOOG["Google OAuth\nToken Verification"]
    end

    MA <-->|"HTTPS JSON + JWT"| API
    WA <-->|"Next.js Rewrite (/api/*)"| API
    WD <-->|"Next.js Rewrite (/api/*)"| API

    MA <-->|"WebSocket / Polling"| WS
    WA <-->|"WebSocket / Polling"| WS
    WD <-->|"WebSocket / Polling"| WS

    API --> CACHE
    API --> DB
    API --> CLD
    API --> RZP
    API --> GOOG
```

### Key Architectural Highlights
- **Single Source of Truth:** Mobile App and Web Frontend both talk to the exact same Backend REST API (`/api/*`) and MySQL/TiDB database (`backend/prisma/schema.prisma`).
- **Next.js Proxy (`frontend/next.config.ts`):** Browser calls `/api/*` and `/uploads/*`, which Next.js rewrites to the backend URL.
- **Caching (`backend/src/services/cache.ts`):** Supplier search queries (`/api/suppliers`) are cached in Redis (with automatic in-memory fallback) for 60 seconds and automatically invalidated when supplier profiles, media, catalog items, or verifications change.
- **Persistent Media (`backend/src/controllers/workflow.controller.ts`):** `/api/upload` uploads images, PDFs, and 15–60s Reel videos to Cloudinary in production (or local `/uploads` in development).
- **Security & Audit:** JWT authentication (`authenticate` + `requireRole`), bcrypt password hashing, rate limiting in production, and full `AuditLog` tracking for critical actions.

---

## 3. Authentication, Onboarding & Role Context Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as Buyer / Supplier / Admin
    participant App as Mobile App or Web Login
    participant AuthAPI as Backend (/api/auth/*)
    participant DB as MySQL / TiDB

    alt Standard Email / Phone Signup
        User->>App: Select Role (BUYER / SUPPLIER / BOTH) & Submit Form
        App->>AuthAPI: POST /api/auth/signup
        AuthAPI->>DB: Create User + Organization + OrganizationMember (+ SupplierProfile if Supplier)
        AuthAPI-->>App: Return JWT accessToken + activeMembership
    else Standard Login
        User->>App: Enter Email or Phone + Password
        App->>AuthAPI: POST /api/auth/login
        AuthAPI->>DB: Verify bcrypt hash + load active memberships
        AuthAPI-->>App: Return JWT accessToken (prefers ADMIN role if present)
    else Google OAuth Login
        User->>App: Sign in with Google
        App->>AuthAPI: POST /api/auth/google (credential)
        AuthAPI-->>App: Return accessToken + requiresOnboarding flag
        opt If requiresOnboarding is true
            User->>App: Fill Organization & Role (BUYER / SUPPLIER)
            App->>AuthAPI: POST /api/auth/google/onboarding
            AuthAPI->>DB: Create Organization + Membership (+ SupplierProfile)
            AuthAPI-->>App: Return updated JWT accessToken
        end
    end
```

### Role & Access Rules
- **Admin Isolation:** `ADMIN` cannot be chosen during public signup. An existing user is promoted via `backend/prisma/admin-bootstrap.sql` (or `npm run admin:create`). Every `/api/admin/*` route independently verifies JWT role `ADMIN` and active `OrganizationMember` status in the database.
- **Multi-Role Switching:** Users with multiple memberships (e.g., `BOTH` Buyer and Supplier) can switch active context via `POST /api/auth/switch-context`, which issues a fresh JWT scoped to the selected `organizationId` and `role`.
- **No OTP Blocker:** Signup and login work directly with email/phone and password (legacy `/verify-otp` and `/resend-otp` endpoints remain as graceful no-ops for backward compatibility).

---

## 4. Supplier Setup, Verification & Content Moderation Flow

```mermaid
flowchart LR
    subgraph SupplierApp["Mobile App (Supplier Workspace)"]
        S1["1. Complete Business Profile\nCompany Info, Categories, Capabilities,\nMachinery, Workforce, Gallery, Certifications"]
        S2["2. Submit Bank / Payout Setup\nPUT /api/payments/supplier/setup"]
        S3["3. Add Catalog Products\nPOST /api/catalog-items"]
        S4["4. Submit Trendy Collection\nPUT /api/trendy-collections/mine"]
        S5["5. Upload Supplier Reel (15-60s)\nPOST /api/upload + POST /api/supplier/reels"]
    end

    subgraph AdminWeb["Web Admin Panel (/admin/*)"]
        A1["/admin/verification\nApprove / Reject Org & Certifications"]
        A2["/admin/payments\nVerify / Reject Supplier Payment Setup"]
        A3["/admin/marketplace\nModerate Catalog Listings"]
        A4["/admin/trendy-collections\nApprove / Reject / Hide Collection"]
        A5["/admin/supplier-reels\nApprove / Reject / Hide Reel"]
    end

    subgraph BuyerVisible["Buyer Discovery (Mobile App)"]
        B1["Verified Supplier Directory\nGET /api/suppliers"]
        B2["Product Marketplace\nGET /api/products"]
        B3["Trendy Collections Feed\nGET /api/trendy-collections"]
        B4["Supplier Reels Feed\nGET /api/reels/feed"]
    end

    S1 --> A1 --> B1
    S2 --> A2
    S3 --> A3 --> B2
    S4 --> A4 --> B3
    S5 --> A5 --> B4
```

### Key Business Rules
- **Supplier Business Categories:** `Garments`, `Fabrics`, `Sampling`, `Trims`.
- **Supplier Profile Depth:** Suppliers can configure piece MOQ, fabric MOQ, monthly production capacity, serviceable regions, machinery & equipment, fabric/trim manufacturing capabilities, workforce resources, business gallery (`COMPANY_LOGO`, `COVER_PHOTO`, `COMPANY_PHOTO`, `FACTORY_PHOTO`, `WORK_PROCESS`), certifications, and client testimonials.
- **Moderation Controls:**
  - Trendy Collections and Supplier Reels start in `PENDING` (`isActive: false`) and only become visible to Buyers after Admin sets `APPROVED` (`isActive: true`).
  - Admin can also moderate catalog items (`/admin/marketplace`), and approving a catalog item requires the supplier organization itself to be `APPROVED`.

---

## 5. Buyer Discovery & RFQ Creation Flow

Buyers on the **Mobile App** (`app/buyer/*`) can discover suppliers and source products in multiple ways, leading to **two RFQ creation paths**:

```mermaid
flowchart TD
    D["Buyer Discovery\nGarments / Fabrics / Trims / Sampling /\nProduct Marketplace / Reels / Trendy Collections"]
    D --> Path1["Path 1: Direct / Custom RFQ\nPOST /api/rfqs"]
    D --> Path2["Path 2: Add to Cart\nPOST /api/cart/items"]

    Path1 --> CheckPublic{"Suppliers Invited?"}
    CheckPublic -->|"No (Public RFQ)"| PublicRfq["isPublic = true\nVisible to all Suppliers"]
    CheckPublic -->|"Yes (Specific Suppliers)"| PrivateRfq["isPublic = false\nCreates RfqInvitation rows"]

    Path2 --> CartSubmit["Checkout Cart as RFQ\nPOST /api/cart/submit-rfq"]
    CartSubmit --> Split["Creates RfqSubmissionGroup\n& auto-splits 1 private RFQ per Supplier"]

    PublicRfq --> Notify["Socket.IO: rfq:created\n+ Supplier Notifications"]
    PrivateRfq --> Notify
    Split --> Notify
```

### Why Cart-to-RFQ Is Smart (`backend/src/controllers/cart.controller.ts`)
- A Buyer can browse products across **multiple different suppliers**, add them to one shared cart, enter delivery location + target date + target price + instructions once, and submit.
- The backend automatically groups cart items by `supplierOrgId` and creates **separate, private RFQs** for each supplier inside a single database transaction, while linking them under one `RfqSubmissionGroup`.

---

## 6. End-to-End Order Lifecycle (Quote to Delivery)

Once an RFQ is live, the complete commercial and manufacturing workflow follows strict state transitions enforced by the backend:

```mermaid
sequenceDiagram
    autonumber
    actor Buyer as Buyer (Mobile / Web)
    participant API as Backend API
    actor Supplier as Supplier (Mobile / Web)

    Note over Buyer,Supplier: 1. Quotation & Negotiation
    Supplier->>API: POST /api/quotations (amount, leadTimeDays, sampleCost, MOQ, terms)
    API-->>Buyer: Realtime "quotation:created"
    opt Optional Revision
        Supplier->>API: PUT /api/quotations/:id (status: REVISED)
    end

    Note over Buyer,Supplier: 2. Purchase Order Creation
    Buyer->>API: POST /api/purchase-orders (Accept Quote)
    Note right of API: Atomic TX: RFQ -> AWARDED, Quote -> ACCEPTED,\nOther Quotes -> REJECTED, PO -> PENDING_ACCEPTANCE,\nCreates 7 Milestones, PaymentPlan & PP Sample
    API-->>Supplier: Realtime "order:created" + Chat PO Message
    Supplier->>API: PATCH /api/purchase-orders/:id/status (ACCEPTED)

    Note over Buyer,Supplier: 3. Pre-Production (PP) Sample & Sample Payment
    Supplier->>API: PATCH /api/samples/:sampleId (set samplePrice)
    Buyer->>API: Pay Sample Amount (Sample Payment -> PAID)
    Supplier->>API: Upload Sample Photos/Files & Mark DISPATCHED
    Buyer->>API: PATCH /api/samples/:sampleId (APPROVED) -> PO becomes SAMPLE_APPROVED

    Note over Buyer,Supplier: 4. Production Payment & Milestone Tracking
    Supplier->>API: POST /api/payments/orders/:id/production-amount
    Buyer->>API: Pay Production Milestone (Razorpay Checkout + Verify / Mock Test)
    Note right of API: Production Payment PAID -> PO moves to PRODUCTION_STARTED
    Supplier->>API: PATCH /api/milestones/:id (Update 7 factory stages)

    Note over Buyer,Supplier: 5. Quality Check (QC) & Delivery Address Gate
    Supplier->>API: POST /api/orders/:id/quality-checks (quantities, 6-point checklist, photos)
    Buyer->>API: PATCH /api/quality-checks/:reportId/review (APPROVE -> READY_TO_DISPATCH)
    Supplier->>API: POST /api/purchase-orders/:id/delivery-address/request
    Buyer->>API: PUT /api/purchase-orders/:id/delivery-address (CONFIRMED)

    Note over Buyer,Supplier: 6. Dispatch, Final Payment & Completion
    Supplier->>API: PATCH /api/purchase-orders/:id/status (DISPATCHED + trackingNumber)
    Note right of API: QC + Dispatch complete -> Final Payment becomes DUE
    Buyer->>API: Pay Final Milestone (Checkout + Verify / Proof Review)
    Buyer->>API: Mark Order DELIVERED / COMPLETED & Submit Review
```

### Order Status Progression (`OrderStatus` Enum)

```mermaid
stateDiagram-v2
    [*] --> PENDING_ACCEPTANCE: Buyer accepts Quote (PO created)
    PENDING_ACCEPTANCE --> ACCEPTED: Supplier accepts PO
    ACCEPTED --> SAMPLE_PENDING: Sample dispatched after sample payment
    SAMPLE_PENDING --> SAMPLE_APPROVED: Buyer approves PP Sample
    ACCEPTED --> SAMPLE_APPROVED: Buyer approves PP Sample
    SAMPLE_APPROVED --> PRODUCTION_STARTED: Production Payment PAID
    PRODUCTION_STARTED --> IN_PRODUCTION: Production milestones progressing
    IN_PRODUCTION --> QC_PENDING: Supplier submits QC Report
    QC_PENDING --> IN_PRODUCTION: Buyer requests QC Recheck
    QC_PENDING --> READY_TO_DISPATCH: Buyer approves QC Report
    READY_TO_DISPATCH --> DISPATCHED: Delivery Address CONFIRMED + Tracking added
    DISPATCHED --> DELIVERED: Buyer marks Delivered
    DELIVERED --> COMPLETED: Order closed
    PENDING_ACCEPTANCE --> CANCELLED: Cancelled
```

### Strict Backend Guardrails (Zero-Bypass Rules)
1. **Sample Gate:** Supplier cannot upload sample photos/files or dispatch a sample until the Buyer's sample payment is `PAID`.
2. **Production Payment Gate:** Supplier can only set the Production Payment amount after the Buyer approves the PP Sample (`SAMPLE_APPROVED`).
3. **Production Start Gate:** Supplier cannot start bulk production (`PRODUCTION_STARTED`) until the `Production Payment` milestone is `PAID`.
4. **QC Gate:** Supplier must submit a full `QualityCheckReport` (inspected/passed/defective counts + all 6 checklist booleans true + photos). Buyer must explicitly approve it (`READY_TO_DISPATCH`) before dispatch.
5. **Delivery Address Gate:** Supplier cannot mark an order `DISPATCHED` until requesting the delivery address and Buyer confirming it (`deliveryAddressStatus === "CONFIRMED"`).

---

## 7. Payment, Escrow Milestones, Refunds & Disputes Flow

```mermaid
flowchart TB
    subgraph Plan["Payment Plan per Purchase Order"]
        M1["Milestone 1: Production Payment\nSupplier sets amount after Sample Approval"]
        M2["Milestone 2: Final Payment\nRemaining balance; becomes DUE after QC & Dispatch"]
    end

    subgraph Modes["Payment Modes"]
        RZP["Production: Razorpay Checkout\n1. POST /payments/milestones/:id/checkout\n2. Buyer pays on Razorpay\n3. POST /payments/verify (HMAC + Razorpay API check)\n4. Backup: POST /payments/webhook (rawBody HMAC)"]
        MOCK["Testing: MOCK_TEST Simulator\nPOST /payments/milestones/:id/test-payment\nOutcomes: SUCCESS / FAILED / PENDING"]
    end

    subgraph Exceptions["Refunds & Disputes"]
        REF["Buyer requests Refund\nPOST /payments/transactions/:id/refunds\n-> Admin approves/rejects in /admin/payments"]
        DISP["Buyer or Supplier raises Dispute\nPOST /orders/:id/disputes\n-> Milestones marked DISPUTED\n-> Admin resolves in /admin/support"]
    end

    M1 --> Modes
    M2 --> Modes
    Modes --> Exceptions
```

---

## 8. Real-Time Sync & Messaging Architecture

Every action across **Mobile App**, **Web Dashboard**, and **Admin Panel** stays live without manual page refreshes via **Socket.IO** (`backend/src/services/realtime.ts`):

- **Authenticated Rooms (assigned server-side from JWT):**
  - `user:<userId>` — Personal notifications (`notification:new`)
  - `org:<organizationId>` — Organization-specific updates (`rfq:created`, `quotation:created`, `quotation:updated`, `order:created`, `order:updated`, `sample:created`, `sample:updated`, `milestone:updated`, `qc:submitted`, `qc:reviewed`, `payment:updated`, `payment:setup_updated`, `payment:refund_updated`, `message:new`)
  - `role:<BUYER | SUPPLIER | ADMIN>` — Role-wide broadcasts (e.g., public RFQs to `SUPPLIER`, admin alerts to `ADMIN`)
  - `public:marketplace` — Global supplier/catalog updates (`supplier:updated`)
- **Chat System (`/api/conversations`):**
  - Conversations are unique per `(buyerOrgId, supplierOrgId)` pair and auto-created when a Purchase Order is issued.
  - Per-user unread message counts are tracked in `ConversationReadState`.

---

## 9. Admin Panel Control Map (`/admin/*`)

The Web Admin Console (`frontend/src/app/(dashboard)/admin/` + `frontend/src/components/layout/AdminLayout.tsx`) gives the owner 11 dedicated sections:

| Admin Route | Backend Endpoint(s) | Owner / Admin Capability |
| :--- | :--- | :--- |
| `/admin` | `GET /api/admin/overview` | Live counts (suppliers, buyers, open RFQs, active orders, verified/pending payments) + Action Center alerts |
| `/admin/users` | `GET/PATCH/DELETE /api/admin/users/*` | Search/filter users, edit profile, change role, activate/deactivate, safe-delete, view user activity |
| `/admin/verification` | `GET /api/admin/organizations/:id`, `PATCH /api/admin/organizations/:id/verification`, `GET/PATCH /api/admin/certifications/*` | Inspect supplier company info, media, certifications & Approve/Reject verification |
| `/admin/marketplace` | `GET /api/admin/marketplace`, `PATCH /api/admin/marketplace/:id/moderation` | Moderate supplier catalog items (`APPROVED` / `REJECTED`) |
| `/admin/trendy-collections` | `GET/PATCH /api/admin/trendy-collections/*` | Approve, reject, or hide supplier trendy collections |
| `/admin/supplier-reels` | `GET/PATCH /api/admin/supplier-reels/*` | Review, approve, reject, or hide supplier video reels |
| `/admin/rfqs` | `GET /api/admin/rfqs/*`, `PATCH /api/admin/rfqs/:id/status` | View all RFQs & competing quotations; update RFQ status (`OPEN`, `CLOSED`, `CANCELLED`) |
| `/admin/orders` | `GET /api/admin/orders/*` | Monitor PO progress, items, milestones, samples, QC reports, payment plans, and event logs |
| `/admin/payments` | `GET /api/admin/payments`, `/payment-setups/*`, `/refunds/*` | Track Razorpay/Mock collections, approve/reject supplier bank setups, process buyer refunds |
| `/admin/support` | `GET /api/admin/disputes`, `PATCH /api/admin/disputes/:id` | Review and resolve order disputes (`UNDER_REVIEW`, `RESOLVED`, `REJECTED`) |
| `/admin/settings` | `GET /api/admin/audit-logs` | View platform-wide `AuditLog` trail |

---

## 10. Deployment & Environment Flow

- **Backend (`render.yaml`):**
  - Build: `npm ci && npx prisma generate && npm run build`
  - Start: `npx prisma migrate deploy && npm start`
  - Health Check: `GET /api/health`
  - Database: MySQL / TiDB Cloud via `DATABASE_URL`
- **Frontend (`frontend/`):**
  - Deployed as Next.js web app (e.g., Vercel, CORS allowlist includes `*.vercel.app` and `CLIENT_ORIGIN`), proxying `/api/*` to the backend.
- **Mobile App (`mobile-app/`):**
  - Configured with Expo Router + EAS (`eas.json`, `app.json`), connecting to `EXPO_PUBLIC_API_URL` (defaults to `https://stitchgrid-backend.onrender.com/api`).
