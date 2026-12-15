export type ResourceSectionId = "buyers" | "suppliers" | "industry" | "support";

export interface ResourceGuideBlock {
  heading: string;
  body: string;
  bullets?: string[];
}

export interface ResourceArticle {
  id: string;
  sectionId: ResourceSectionId;
  sectionTitle: string;
  title: string;
  summary: string;
  readTime: string;
  blocks: ResourceGuideBlock[];
  tip?: string;
  primaryCta: {
    label: string;
    href: string;
    guestAppend?: boolean;
    authRequired?: boolean;
  };
  secondaryCta?: {
    label: string;
    href: string;
    guestAppend?: boolean;
    authRequired?: boolean;
  };
}

export interface ResourceSectionGroup {
  id: ResourceSectionId;
  title: string;
  description: string;
  items: ResourceArticle[];
}

export const RESOURCE_SECTIONS: ResourceSectionGroup[] = [
  {
    id: "buyers",
    title: "For Buyers",
    description:
      "Step-by-step sourcing guidance for finding verified manufacturers, requesting quotes, ordering samples, and scaling bulk production.",
    items: [
      {
        id: "how-to-source-products",
        sectionId: "buyers",
        sectionTitle: "For Buyers",
        title: "How to Source Products",
        summary:
          "Discover verified apparel, fabric, and trim suppliers on STITCHGRID using category discovery, filters, and direct sourcing requests.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "1. Browse by Category or Keyword Search",
            body: "Use the All Categories menu, horizontal category strip, or search bar to narrow down products across Fabrics & Textiles, Garments & Apparel, Trims & Accessories, Sampling, and Printing & Embroidery.",
            bullets: [
              "Filter results by MOQ, unit price range, gender segment, or Ready Stock status.",
              "Switch to Image Search to visually match similar garment or fabric listings.",
              "Click any product card to review tiered pricing, GSM/material specs, and supplier profile details.",
            ],
          },
          {
            heading: "2. Evaluate Supplier Profiles Before Ordering",
            body: "Open a supplier's profile to check organization details, verification status badge, location, capabilities, and available product catalog before sending an inquiry.",
          },
          {
            heading: "3. Save Shortlists or Start a Quotation",
            body: "Save shortlisted items to your Wishlist, add multiple products to your Inquiry Basket to request quotes together, or submit an RFQ directly for custom specifications.",
          },
        ],
        tip: "When sourcing custom styles, inspect Ready Stock listings first if you need urgent dispatch, or submit a detailed RFQ with fabric composition and target quantity.",
        primaryCta: {
          label: "Explore All Categories",
          href: "/buyer/categories",
          guestAppend: true,
        },
        secondaryCta: {
          label: "Browse Marketplace",
          href: "/buyer/products",
          guestAppend: true,
        },
      },
      {
        id: "how-to-post-an-rfq",
        sectionId: "buyers",
        sectionTitle: "For Buyers",
        title: "How to Post an RFQ",
        summary:
          "Write clear Requests for Quotation so apparel manufacturers and textile mills can respond quickly with accurate pricing and lead times.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "1. Prepare Your Product Requirements",
            body: "Include exact details in your RFQ title and description so suppliers do not have to guess specifications before quoting.",
            bullets: [
              "Product name and category (e.g., 240 GSM Cotton Terry Hoodie or 12 oz Rigid Denim Fabric).",
              "Target order quantity and unit (Piece(s), Meter(s), Kg, Roll(s)).",
              "Size ratio, colorways, GSM/composition, and branding or packaging needs.",
            ],
          },
          {
            heading: "2. Submit via Easy Sourcing or Buyer RFQs",
            body: "Use the Easy Sourcing form on the Buyer homepage for a quick request, or sign in as a Buyer and open Post RFQ to build structured multi-item requests and invite specific suppliers.",
          },
          {
            heading: "3. Track Incoming Responses",
            body: "Once published, monitor your requests in the RFQs workspace and respond promptly to supplier clarification messages in Messages.",
          },
        ],
        tip: "Specific fabric weights (GSM), target delivery timeline, and realistic MOQs consistently attract faster and more accurate supplier quotations.",
        primaryCta: {
          label: "Post an RFQ",
          href: "/rfqs",
          authRequired: true,
        },
        secondaryCta: {
          label: "Use Homepage Easy Sourcing",
          href: "/buyer/products#easy-sourcing",
          guestAppend: true,
        },
      },
      {
        id: "how-to-compare-quotes",
        sectionId: "buyers",
        sectionTitle: "For Buyers",
        title: "How to Compare Quotes",
        summary:
          "Evaluate supplier quotations beyond headline unit price by checking MOQ tiers, sampling readiness, payment terms, and lead time.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "1. Look Beyond Unit Price Alone",
            body: "Compare each supplier quote on total landed value rather than per-piece rate alone.",
            bullets: [
              "Confirm whether fabric weight (GSM), trim hardware, and finishing match your specification.",
              "Check quoted lead time against your seasonal launch or export deadline.",
              "Verify payment milestone split (advance vs balance stages) and sampling fee adjustability.",
            ],
          },
          {
            heading: "2. Check Organization Verification & Past Offerings",
            body: "Look for verified organization status and review supplier manufacturing capabilities—such as cutting, stitching, printing, embroidery, and quality inspection workflows.",
          },
          {
            heading: "3. Negotiate & Convert to Purchase Order",
            body: "Use STITCHGRID Messages to clarify tolerances, packaging, or volume breaks before accepting a quotation into an active Purchase Order.",
          },
        ],
        primaryCta: {
          label: "View My Quotations",
          href: "/quotations",
          authRequired: true,
        },
        secondaryCta: {
          label: "Open Messages",
          href: "/messages",
          authRequired: true,
        },
      },
      {
        id: "sample-ordering-guide",
        sectionId: "buyers",
        sectionTitle: "For Buyers",
        title: "Sample Ordering Guide",
        summary:
          "Reduce bulk production risk by ordering proto samples, fit samples, size sets, and wash samples before confirming volume orders.",
        readTime: "4 min read",
        blocks: [
          {
            heading: "1. Understand Sample Types on STITCHGRID",
            body: "Different sourcing stages require different sample types:",
            bullets: [
              "Fabric / Lab Dip Samples: Validate hand-feel, drape, shrinkage, and shade accuracy.",
              "Proto Sample: First physical garment validating construction, stitching, and silhouette.",
              "Fit & Size Set Samples: Check grading accuracy across sizes (e.g., S to XXL).",
              "Wash Sample: Confirm post-wash shrinkage, colorfastness, and enzyme/distress finish.",
            ],
          },
          {
            heading: "2. Manage Requests & Approvals",
            body: "Submit sample requests from the Samples workspace or product/category sampling workflows. Track supplier dispatch, review delivered samples, and record approval or revision notes in one place.",
          },
        ],
        tip: "Keep a sealed reference sample from your approved lot to serve as the benchmark during bulk production quality checks.",
        primaryCta: {
          label: "Open Sampling Services",
          href: "/buyer/categories?tab=sampling",
          guestAppend: true,
        },
        secondaryCta: {
          label: "Manage Samples",
          href: "/samples",
          authRequired: true,
        },
      },
      {
        id: "bulk-buying-guide",
        sectionId: "buyers",
        sectionTitle: "For Buyers",
        title: "Bulk Buying Guide",
        summary:
          "Plan tiered quantities, factory capacity allocation, milestone payments, and dispatch coordination for wholesale and private-label orders.",
        readTime: "4 min read",
        blocks: [
          {
            heading: "1. Leverage Tiered Bulk Pricing",
            body: "Most STITCHGRID product listings display volume-based pricing tiers (for example, base MOQ tier, mid-volume tier, and high-volume wholesale tier). Grouping sizes or colorways under a single fabric lot unlocks lower unit pricing.",
          },
          {
            heading: "2. Use Inquiry Basket for Multi-Item Sourcing",
            body: "Add garments, fabrics, or trims to your Inquiry Basket to keep quantities, selected shades, or size breakdowns organized before submitting checkout/quote requests.",
          },
          {
            heading: "3. Track Production Milestones & Delivery",
            body: "Once a Purchase Order is active, monitor milestone payment stages, quality updates, and shipment tracking inside your Orders dashboard.",
          },
        ],
        primaryCta: {
          label: "Open Inquiry Basket",
          href: "/buyer/cart",
          guestAppend: true,
        },
        secondaryCta: {
          label: "View My Orders",
          href: "/orders",
          authRequired: true,
        },
      },
      {
        id: "buyer-faq",
        sectionId: "buyers",
        sectionTitle: "For Buyers",
        title: "Buyer FAQ",
        summary:
          "Quick answers to common buyer questions on browsing, registration, RFQs, sampling, orders, and payments.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "Can I explore products before creating a buyer account?",
            body: "Yes. Guest visitors can browse categories, filter products, inspect supplier profiles, view tiered pricing, and organize an Inquiry Basket without signing in. Sign-in is requested when posting official RFQs, messaging suppliers, or managing orders.",
          },
          {
            heading: "How do B2B orders and payments work?",
            body: "STITCHGRID uses B2B quotation and Purchase Order milestone workflows rather than plain consumer checkout. Payments follow agreed supplier quotation terms and PO milestones.",
          },
          {
            heading: "How do I find verified manufacturers?",
            body: "Look for the verified badge on product cards and supplier organization profiles, indicating the supplier organization has completed STITCHGRID's verification review.",
          },
        ],
        primaryCta: {
          label: "Browse Products",
          href: "/buyer/products",
          guestAppend: true,
        },
        secondaryCta: {
          label: "Register Buyer Account",
          href: "/register?role=BUYER",
        },
      },
    ],
  },
  {
    id: "suppliers",
    title: "For Suppliers",
    description:
      "Guidance for apparel factories, fabric mills, trim vendors, and printing units to onboard, showcase catalogs, quote RFQs, and fulfill orders.",
    items: [
      {
        id: "how-to-become-a-supplier",
        sectionId: "suppliers",
        sectionTitle: "For Suppliers",
        title: "How to Become a Supplier",
        summary:
          "Register your manufacturing unit, fabric mill, or trims business and complete organization verification to win B2B buyer inquiries.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "1. Register a Supplier Organization",
            body: "Choose Supplier / Manufacturer during organization registration and submit your business name, city, primary business category (Garments, Fabrics, Trims, Sampling, Printing, etc.), and contact details.",
          },
          {
            heading: "2. Complete Business Profile & Verification",
            body: "Add factory descriptions, production capacities, certifications, and showcase photos in your Supplier settings so buyers and platform reviewers can verify your business.",
          },
          {
            heading: "3. Set Up Payment Details",
            body: "Configure your payout/settlement details in Settings or Payments so approved PO milestones and order settlements process smoothly.",
          },
        ],
        primaryCta: {
          label: "Register as Supplier",
          href: "/register?role=SUPPLIER",
        },
        secondaryCta: {
          label: "Go to Supplier Dashboard",
          href: "/dashboard",
          authRequired: true,
        },
      },
      {
        id: "how-to-upload-products",
        sectionId: "suppliers",
        sectionTitle: "For Suppliers",
        title: "How to Upload Products",
        summary:
          "Create high-converting catalog listings with clear photography, accurate category mapping, MOQ rules, and tiered bulk pricing.",
        readTime: "4 min read",
        blocks: [
          {
            heading: "1. Choose Exact Category & Subcategory",
            body: "Assign each item to the accurate category (e.g., Hoodies, Denim Fabrics, Zippers) and specify target gender or application so buyer category filters show your product to the right buyers.",
          },
          {
            heading: "2. Add Clear Photos & Technical Specs",
            body: "Upload clean, well-lit product photos with full visibility (front, detail texture, finish), along with GSM, fabric composition, available sizes/shades, and manufacturing capabilities.",
          },
          {
            heading: "3. Configure MOQ & Volume Tiers",
            body: "Define transparent minimum order quantities, unit types (piece, meter, kg), Ready Stock status where applicable, and multi-tier volume discounts.",
          },
        ],
        primaryCta: {
          label: "Manage Supplier Catalog",
          href: "/marketplace",
          authRequired: true,
        },
        secondaryCta: {
          label: "Open Supplier Dashboard",
          href: "/dashboard",
          authRequired: true,
        },
      },
      {
        id: "how-to-manage-rfqs",
        sectionId: "suppliers",
        sectionTitle: "For Suppliers",
        title: "How to Manage RFQs",
        summary:
          "Review incoming buyer sourcing requests, prioritize matching capabilities, and clarify specifications before quoting.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "1. Monitor Buyer Requests Daily",
            body: "Open Buyer Requests from your Supplier dashboard to view open RFQs matching your categories, required quantities, and customization notes.",
          },
          {
            heading: "2. Screen Requirements Against Capacity",
            body: "Verify whether the requested fabric weight, trim spec, target quantity, and delivery schedule align with your production lines before committing.",
          },
          {
            heading: "3. Message Buyers Early for Missing Specs",
            body: "If tech packs, size charts, or packaging standards need clarification, reach out through Messages so your quotation is accurate and competitive.",
          },
        ],
        primaryCta: {
          label: "View Buyer Requests",
          href: "/rfqs",
          authRequired: true,
        },
      },
      {
        id: "how-to-submit-quotations",
        sectionId: "suppliers",
        sectionTitle: "For Suppliers",
        title: "How to Submit Quotations",
        summary:
          "Present structured, transparent B2B quotes with clear unit pricing, sample cost, lead time, and payment milestone terms.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "1. Break Down Price & Terms Clearly",
            body: "Submit itemized unit pricing along with MOQ, production lead time in days, sample availability/charge, and clear payment milestone terms.",
          },
          {
            heading: "2. Highlight Value-Added Services",
            body: "Mention supported finishing steps such as custom woven labels, screen printing, embroidery, enzyme washing, or export-ready carton packing.",
          },
        ],
        primaryCta: {
          label: "Manage Quotations",
          href: "/quotations",
          authRequired: true,
        },
      },
      {
        id: "supplier-growth-guide",
        sectionId: "suppliers",
        sectionTitle: "For Suppliers",
        title: "Supplier Growth Guide",
        summary:
          "Increase buyer trust and order conversion through organization verification, timely RFQ replies, sample execution, and on-time delivery.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "Best Practices for Higher Order Conversion",
            body: "Verified suppliers with complete capability profiles, high-resolution product images, and competitive MOQ flexibility appear prominently across buyer discovery.",
            bullets: [
              "Keep your product catalog and Ready Stock availability up to date.",
              "Respond quickly to buyer messages and sample requests.",
              "Update production progress and dispatch tracking consistently on active POs.",
            ],
          },
        ],
        primaryCta: {
          label: "Open Supplier Settings",
          href: "/settings",
          authRequired: true,
        },
      },
      {
        id: "supplier-faq",
        sectionId: "suppliers",
        sectionTitle: "For Suppliers",
        title: "Supplier FAQ",
        summary:
          "Common answers for garment manufacturers, mills, and trim vendors regarding onboarding, verification, orders, and payouts.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "What types of suppliers can join STITCHGRID?",
            body: "Garment manufacturers, knitwear and woven fabric mills, trim & accessory suppliers, sampling studios, and printing/embroidery units can all register and list products or services.",
          },
          {
            heading: "How do I receive payments for orders?",
            body: "Orders follow PO milestone plans tracked in your Payments workspace. Complete your supplier payout configuration in Settings so milestone releases settle properly.",
          },
        ],
        primaryCta: {
          label: "Supplier Payments",
          href: "/payments",
          authRequired: true,
        },
        secondaryCta: {
          label: "Register Organization",
          href: "/register?role=SUPPLIER",
        },
      },
    ],
  },
  {
    id: "industry",
    title: "Industry Knowledge",
    description:
      "Practical textile, garment construction, MOQ pricing, quality inspection, and OEM/ODM manufacturing references for apparel buyers and factories.",
    items: [
      {
        id: "fabric-guide",
        sectionId: "industry",
        sectionTitle: "Industry Knowledge",
        title: "Fabric Guide",
        summary:
          "Compare Cotton, Denim, Linen, Silk, Knitted, Woven, Polyester, and Blended fabrics by weight, weave, and garment use case.",
        readTime: "5 min read",
        blocks: [
          {
            heading: "Popular Apparel Fabric Families",
            body: "Selecting the right base fabric determines drape, breathability, shrinkage, and unit cost:",
            bullets: [
              "Single Jersey & French Terry (Cotton / Poly-Cotton): Ideal for T-shirts (160–240 GSM), sweatshirts, and hoodies (280–420 GSM).",
              "Denim & Twill (Woven Cotton / Stretch): Structured weave for jeans, workwear jackets, overshirts, and chinos (8–14 oz).",
              "Linen & Viscose / Rayon: Breathable summer shirting, dresses, kurtis, and resort co-ords.",
              "Performance Polyester / Nylon Knits: Moisture-wicking activewear, swimwear, and sportswear.",
            ],
          },
        ],
        primaryCta: {
          label: "Browse Fabrics Category",
          href: "/buyer/categories?tab=fabrics",
          guestAppend: true,
        },
      },
      {
        id: "garment-manufacturing-guide",
        sectionId: "industry",
        sectionTitle: "Industry Knowledge",
        title: "Garment Manufacturing Guide",
        summary:
          "Understand the complete cut-make-trim (CMT) and full-package production flow from pattern making to finished export cartons.",
        readTime: "4 min read",
        blocks: [
          {
            heading: "Core Apparel Production Stages",
            body: "Full-package garment manufacturing moves through well-defined checkpoints:",
            bullets: [
              "1. Tech Pack & Pattern Grading: Spec sheets, POM measurements, and size grading.",
              "2. Fabric Sourcing & Inspection: Shade band checks, shrinkage testing, and fabric relaxation.",
              "3. Cutting & Bundling: CAD marker layout and panel numbering.",
              "4. Stitching & Value Addition: Assembly lines, screen/DTG printing, embroidery, and trims.",
              "5. Washing, Finishing & Packing: Bio/enzyme wash, pressing, AQL inspection, and polybag/carton packing.",
            ],
          },
        ],
        primaryCta: {
          label: "Explore Manufacturing Services",
          href: "/buyer/categories?tab=manufacturing",
          guestAppend: true,
        },
      },
      {
        id: "textile-terminology",
        sectionId: "industry",
        sectionTitle: "Industry Knowledge",
        title: "Textile Terminology",
        summary:
          "Essential garment & textile sourcing glossary covering GSM, Denier, Thread Count, AQL, Tech Pack, Lab Dip, and Shrinkage.",
        readTime: "4 min read",
        blocks: [
          {
            heading: "Key Terms Used in Quotes & Tech Packs",
            body: "Use consistent terminology in RFQs to avoid miscommunication with mills and factories:",
            bullets: [
              "GSM (Grams per Square Meter): Standard fabric weight metric (higher GSM = heavier/thicker fabric).",
              "Lab Dip: Small dyed fabric swatches submitted by the mill to approve Pantone color shade.",
              "Tech Pack: Technical blueprint specifying measurements (POM), stitch type, trims, and artwork placement.",
              "Shrinkage Allowance: Dimensional change after washing, typically tested before bulk cutting.",
              "POM (Point of Measure): Exact garment locations measured during fit approval and QC.",
            ],
          },
        ],
        primaryCta: {
          label: "Browse Product Catalog",
          href: "/buyer/products",
          guestAppend: true,
        },
      },
      {
        id: "moq-and-bulk-pricing-guide",
        sectionId: "industry",
        sectionTitle: "Industry Knowledge",
        title: "MOQ & Bulk Pricing Guide",
        summary:
          "Learn why suppliers set Minimum Order Quantities (MOQs) per fabric dye lot or style and how tiered pricing optimizes your cost.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "Why MOQ Matters in Textile & Apparel Sourcing",
            body: "Mills and garment factories incur fixed setup costs for dyeing vats, cutting tables, screen printing frames, and assembly line changeovers. Higher quantities amortize setup across more units.",
            bullets: [
              "Ready Stock / Low-MOQ orders start faster with existing dyed fabric rolls.",
              "Custom Pantone dyeing or custom GSM knitting requires higher fabric MOQs.",
              "Splitting one base fabric across multiple styles can help satisfy mill MOQs while keeping variety.",
            ],
          },
        ],
        primaryCta: {
          label: "View Ready Stock & Tier Pricing",
          href: "/buyer/products",
          guestAppend: true,
        },
      },
      {
        id: "quality-standards",
        sectionId: "industry",
        sectionTitle: "Industry Knowledge",
        title: "Quality Standards",
        summary:
          "Overview of inline quality control, garment measurement tolerances, colorfastness checks, and pre-shipment inspection checkpoints.",
        readTime: "4 min read",
        blocks: [
          {
            heading: "Production Quality Checkpoints",
            body: "Consistent quality starts well before final packing:",
            bullets: [
              "Raw Material Check: GSM verification, defect/hole inspection (4-point fabric system), and shade uniformity.",
              "Inline Inspection: Checking stitch density (SPI), seam strength, print alignment, and zipper functionality early in sewing.",
              "Final Inspection: Checking finished measurements against approved size spec, loose threads, labeling accuracy, and moisture/packing.",
            ],
          },
        ],
        primaryCta: {
          label: "Explore Quality-Focused Suppliers",
          href: "/buyer/categories?tab=manufacturing",
          guestAppend: true,
        },
      },
      {
        id: "oem-odm-guide",
        sectionId: "industry",
        sectionTitle: "Industry Knowledge",
        title: "OEM / ODM Guide",
        summary:
          "Understand the difference between OEM (custom manufacturing from your tech pack) and ODM (customizing supplier-designed blanks/styles).",
        readTime: "3 min read",
        blocks: [
          {
            heading: "OEM vs. ODM on STITCHGRID",
            body: "Choose the production model that matches your brand stage and timeline:",
            bullets: [
              "OEM (Original Equipment Manufacturing): You supply the exact tech pack, silhouette, measurements, artwork, and custom label details; the factory manufactures to your blueprint.",
              "ODM (Original Design Manufacturing): You select an existing supplier pattern, blank hoodie, tee, or denim style and customize branding, prints, embroidery, and tags for faster launch.",
            ],
          },
        ],
        primaryCta: {
          label: "Browse Garments & Apparel",
          href: "/buyer/categories?tab=garments",
          guestAppend: true,
        },
      },
    ],
  },
  {
    id: "support",
    title: "Help & Support",
    description:
      "Access STITCHGRID platform help, order & dispatch guidance, PO milestone payment support, and issue resolution.",
    items: [
      {
        id: "help-center",
        sectionId: "support",
        sectionTitle: "Help & Support",
        title: "Help Center",
        summary:
          "Central starting point for account setup, verification questions, RFQ workflows, orders, and platform navigation.",
        readTime: "2 min read",
        blocks: [
          {
            heading: "Quick Navigation by Workflow",
            body: "Jump straight to the operational area you need inside STITCHGRID:",
            bullets: [
              "Sourcing & Discovery: Browse Categories, Search by Image, and compare tiered product listings.",
              "Requests & Quotations: Create RFQs, invite suppliers, and review received quotes.",
              "Orders & Tracking: Follow production stages, milestone updates, and shipment status.",
              "Account & Organization: Manage saved delivery addresses, profile details, and verification status.",
            ],
          },
        ],
        primaryCta: {
          label: "Browse Marketplace",
          href: "/buyer/products",
          guestAppend: true,
        },
        secondaryCta: {
          label: "Open Privacy Policy",
          href: "/privacy-policy",
        },
      },
      {
        id: "frequently-asked-questions",
        sectionId: "support",
        sectionTitle: "Help & Support",
        title: "Frequently Asked Questions",
        summary:
          "Answers to common buyer and supplier questions about accounts, verification, RFQs, sampling, and transactions.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "Platform Basics",
            body: "Key facts about using STITCHGRID across web and mobile:",
            bullets: [
              "Both the web application and mobile app connect to the same STITCHGRID account, orders, RFQs, and cart.",
              "Organization verification helps buyers identify reviewed factories, mills, and vendors.",
              "Quotes and Purchase Orders retain full item, variant, and milestone breakdown history.",
            ],
          },
        ],
        primaryCta: {
          label: "Sign In to Account",
          href: "/login",
        },
      },
      {
        id: "contact-support",
        sectionId: "support",
        sectionTitle: "Help & Support",
        title: "Contact Support",
        summary:
          "Reach the STITCHGRID support team for onboarding assistance, verification queries, privacy requests, or order escalations.",
        readTime: "2 min read",
        blocks: [
          {
            heading: "Official Support Channels",
            body: "Include your organization name, registered email, and order or RFQ reference ID when contacting us so our team can respond faster.",
            bullets: [
              "Email Support: officialsocialure@gmail.com",
              "In-App Order/Dispute Support: Open Disputes inside your authenticated dashboard to log order-specific issues.",
            ],
          },
        ],
        primaryCta: {
          label: "Email Support",
          href: "mailto:officialsocialure@gmail.com",
        },
        secondaryCta: {
          label: "Open Disputes Workspace",
          href: "/disputes",
          authRequired: true,
        },
      },
      {
        id: "order-and-delivery-help",
        sectionId: "support",
        sectionTitle: "Help & Support",
        title: "Order & Delivery Help",
        summary:
          "Track production status, dispatch milestones, delivery addresses, and shipment confirmation steps for active Purchase Orders.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "Managing Deliveries & Addresses",
            body: "Ensure your factory, warehouse, or office address is saved accurately during checkout or RFQ creation.",
            bullets: [
              "Review saved addresses and set a default delivery location in Delivery Addresses.",
              "Track supplier production, QC submission, dispatch details, and courier updates in Orders.",
              "Confirm delivery upon receipt and submit product/supplier feedback after completion.",
            ],
          },
        ],
        primaryCta: {
          label: "Manage Delivery Addresses",
          href: "/buyer/delivery-address",
          guestAppend: true,
        },
        secondaryCta: {
          label: "Open Orders",
          href: "/orders",
          authRequired: true,
        },
      },
      {
        id: "payment-help",
        sectionId: "support",
        sectionTitle: "Help & Support",
        title: "Payment Help",
        summary:
          "How STITCHGRID PO milestone payments, advance/balance splits, and transaction records work across buyer and supplier accounts.",
        readTime: "3 min read",
        blocks: [
          {
            heading: "PO Milestone Payment Structure",
            body: "B2B sourcing orders are structured around supplier-agreed quotation terms and Purchase Order milestones rather than unverified transfers.",
            bullets: [
              "Review payment milestones inside Order Details or the Payments page before initiating payment.",
              "Authorized online payments are facilitated through supported payment partners with status synced to your order.",
              "Refund and dispute states remain linked directly to the underlying Purchase Order.",
            ],
          },
        ],
        primaryCta: {
          label: "Open Payments",
          href: "/payments",
          authRequired: true,
        },
      },
      {
        id: "report-an-issue",
        sectionId: "support",
        sectionTitle: "Help & Support",
        title: "Report an Issue",
        summary:
          "Flag damaged shipments, quality discrepancies, delayed dispatches, or account/listing issues directly for platform review.",
        readTime: "2 min read",
        blocks: [
          {
            heading: "Raising an Order or Listing Issue",
            body: "If an order milestone, delivery, or product listing has an issue, report it promptly with supporting details:",
            bullets: [
              "Order & Quality Disputes: Open the Disputes section from your dashboard to submit an order-linked case.",
              "Listing or Account Issues: Email officialsocialure@gmail.com with screenshots and the product/organization link.",
            ],
          },
        ],
        primaryCta: {
          label: "Open Disputes",
          href: "/disputes",
          authRequired: true,
        },
        secondaryCta: {
          label: "Email Support Team",
          href: "mailto:officialsocialure@gmail.com",
        },
      },
    ],
  },
];

export const ALL_RESOURCE_ARTICLES: ResourceArticle[] = RESOURCE_SECTIONS.flatMap(
  (sec) => sec.items
);

export function findResourceArticle(topicId?: string | null): ResourceArticle {
  if (topicId) {
    const match = ALL_RESOURCE_ARTICLES.find((a) => a.id === topicId);
    if (match) return match;
  }
  return ALL_RESOURCE_ARTICLES[0];
}
