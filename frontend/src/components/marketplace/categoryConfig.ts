import type { MarketplaceCategory } from "./homeConfig";

export type CategoryScreenKey =
  | "all-categories"
  | "garments"
  | "fabrics"
  | "trims"
  | "sampling"
  | "manufacturing"
  | "mens-wear"
  | "womens-wear"
  | "kids-wear"
  | "unisex"
  | "more";

export type CategoryActionTarget =
  | { type: "products"; params: Record<string, string>; label: string }
  | { type: "tab"; tab: CategoryScreenKey; preselectSubcategory?: string }
  | { type: "rfq"; category: string; productName: string }
  | {
      type: "service_modal";
      title: string;
      subtitle: string;
      searchTerm: string;
      businessCategory?: string;
    };

export interface CategoryTileItem {
  id: string;
  label: string;
  image?: string;
  icon?: string;
  action: CategoryActionTarget;
}

export interface CategorySectionBlock {
  title: string;
  layout: "grid3" | "grid4" | "segment2x2" | "iconRow4";
  items: CategoryTileItem[];
}

export interface CategoryScreenConfig {
  key: CategoryScreenKey;
  sidebarLabel: string;
  headerTitle: string;
  showBackArrow: boolean;
  sidebarIcon?: string;
  sidebarImage?: string;
  countCategoryKey?: "Garments" | "Fabrics" | "Trims" | "Sampling";
  defaultProductParams: Record<string, string>;
  sections: CategorySectionBlock[];
}

export const CATEGORY_MODULE_SCREENS: CategoryScreenConfig[] = [
  // 1. For You / All Categories
  {
    key: "all-categories",
    sidebarLabel: "For You",
    headerTitle: "All Categories",
    showBackArrow: false,
    sidebarIcon: "shopping_bag",
    defaultProductParams: { sort: "POPULAR" },
    sections: [
      {
        title: "Popular Categories",
        layout: "grid3",
        items: [
          {
            id: "pop-shirts",
            label: "Shirts",
            image: "/images/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Shirts",
              params: { categorySlug: "shirts", businessCategory: "Garments", category: "Shirts" },
            },
          },
          {
            id: "pop-hoodies",
            label: "Hoodies",
            image: "/images/categories/garments/hoodies.jpg",
            action: {
              type: "products",
              label: "Hoodies",
              params: {
                categorySlug: "hoodies-and-sweatshirts",
                businessCategory: "Garments",
                category: "Hoodies",
              },
            },
          },
          {
            id: "pop-fabrics",
            label: "Fabrics",
            image: "/images/categories/fabrics.png",
            action: {
              type: "products",
              label: "Fabrics",
              params: { categorySlug: "fabrics", businessCategory: "Fabrics", category: "Fabrics" },
            },
          },
          {
            id: "pop-trims",
            label: "Trims",
            image: "/images/categories/trims/zippers.jpg",
            action: {
              type: "products",
              label: "Trims",
              params: { categorySlug: "trims", businessCategory: "Trims", category: "Trims" },
            },
          },
          {
            id: "pop-sampling",
            label: "Sampling",
            image: "/images/categories/sampling.png",
            action: {
              type: "products",
              label: "Sampling",
              params: { businessCategory: "Sampling", category: "Sampling" },
            },
          },
          {
            id: "pop-manufacturing",
            label: "Manufacturing",
            image: "/images/categories/manufacturing/stitching.jpg",
            action: {
              type: "products",
              label: "Manufacturing",
              params: { businessCategory: "Garments", customization: "true" },
            },
          },
        ],
      },
      {
        title: "Shop by Segment",
        layout: "segment2x2",
        items: [
          {
            id: "seg-men",
            label: "Men's Wear",
            image: "/images/categories/more/segment-men.jpg",
            action: {
              type: "products",
              label: "Men's Wear",
              params: { categorySlug: "mens-wear", businessCategory: "Garments", gender: "Men" },
            },
          },
          {
            id: "seg-women",
            label: "Women's Wear",
            image: "/images/categories/more/segment-women.jpg",
            action: {
              type: "products",
              label: "Women's Wear",
              params: { categorySlug: "womens-wear", businessCategory: "Garments", gender: "Women" },
            },
          },
          {
            id: "seg-kids",
            label: "Kids Wear",
            image: "/images/categories/more/segment-kids.jpg",
            action: {
              type: "products",
              label: "Kids Wear",
              params: { categorySlug: "kids-wear", businessCategory: "Garments", category: "Kidswear" },
            },
          },
          {
            id: "seg-unisex",
            label: "Unisex",
            image: "/images/categories/more/segment-unisex.jpg",
            action: {
              type: "products",
              label: "Unisex",
              params: { businessCategory: "Garments", gender: "Unisex" },
            },
          },
        ],
      },
    ],
  },

  // 2. Garments
  {
    key: "garments",
    sidebarLabel: "Garments",
    headerTitle: "Garments",
    showBackArrow: true,
    sidebarImage: "/images/categories/garments.png",
    countCategoryKey: "Garments",
    defaultProductParams: { businessCategory: "Garments" },
    sections: [
      {
        title: "Shop by Garment Type",
        layout: "grid4",
        items: [
          {
            id: "g-tshirts",
            label: "T-Shirts",
            image: "/images/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "T-Shirts",
              params: { categorySlug: "t-shirts", businessCategory: "Garments", category: "T-Shirts" },
            },
          },
          {
            id: "g-shirts",
            label: "Shirts",
            image: "/images/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Shirts",
              params: { categorySlug: "shirts", businessCategory: "Garments", category: "Shirts" },
            },
          },
          {
            id: "g-hoodies",
            label: "Hoodies",
            image: "/images/categories/garments/hoodies.jpg",
            action: {
              type: "products",
              label: "Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies" },
            },
          },
          {
            id: "g-polo",
            label: "Polo Shirts",
            image: "/images/categories/garments/polo-shirts.jpg",
            action: {
              type: "products",
              label: "Polo Shirts",
              params: { businessCategory: "Garments", category: "Polo Shirts" },
            },
          },
          {
            id: "g-sweatshirts",
            label: "Sweatshirts",
            image: "/images/categories/garments/sweatshirts.jpg",
            action: {
              type: "products",
              label: "Sweatshirts",
              params: { businessCategory: "Garments", category: "Sweatshirts" },
            },
          },
          {
            id: "g-jackets",
            label: "Jackets",
            image: "/images/categories/garments/jackets.jpg",
            action: {
              type: "products",
              label: "Jackets",
              params: { categorySlug: "jackets-and-coats", businessCategory: "Garments", category: "Jackets" },
            },
          },
          {
            id: "g-blazers",
            label: "Blazers",
            icon: "dry_cleaning",
            action: {
              type: "products",
              label: "Blazers",
              params: { businessCategory: "Garments", category: "Blazers" },
            },
          },
          {
            id: "g-jeans",
            label: "Jeans",
            image: "/images/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans" },
            },
          },
          {
            id: "g-trousers",
            label: "Trousers",
            image: "/images/categories/garments/trousers.png",
            action: {
              type: "products",
              label: "Trousers",
              params: { businessCategory: "Garments", category: "Trousers" },
            },
          },
          {
            id: "g-dresses",
            label: "Dresses & Kurtis",
            image: "/images/categories/dresses-and-kurtis.png",
            action: {
              type: "products",
              label: "Dresses & Kurtis",
              params: { categorySlug: "dresses-and-kurtis", businessCategory: "Garments", category: "Dresses" },
            },
          },
          {
            id: "g-uniforms",
            label: "Uniforms",
            icon: "badge",
            action: {
              type: "products",
              label: "Uniforms",
              params: { categorySlug: "uniforms-and-workwear", businessCategory: "Garments", category: "Uniforms" },
            },
          },
        ],
      },
      {
        title: "Explore More",
        layout: "iconRow4",
        items: [
          {
            id: "gm-new",
            label: "New Arrivals",
            icon: "auto_awesome",
            action: {
              type: "products",
              label: "New Arrivals",
              params: { businessCategory: "Garments", sort: "NEWEST" },
            },
          },
          {
            id: "gm-best",
            label: "Best Sellers",
            icon: "local_fire_department",
            action: {
              type: "products",
              label: "Best Sellers",
              params: { businessCategory: "Garments", sort: "POPULAR" },
            },
          },
          {
            id: "gm-custom",
            label: "Custom Garments",
            icon: "design_services",
            action: {
              type: "products",
              label: "Custom Garments",
              params: { businessCategory: "Garments", customization: "true" },
            },
          },
          {
            id: "gm-bulk",
            label: "Bulk Orders",
            icon: "inventory_2",
            action: {
              type: "products",
              label: "Bulk Garments",
              params: { businessCategory: "Garments", hasPriceTiers: "true", sort: "POPULAR" },
            },
          },
        ],
      },
    ],
  },

  // 3. Fabrics
  {
    key: "fabrics",
    sidebarLabel: "Fabrics",
    headerTitle: "Fabrics",
    showBackArrow: true,
    sidebarImage: "/images/categories/fabrics.png",
    countCategoryKey: "Fabrics",
    defaultProductParams: { businessCategory: "Fabrics" },
    sections: [
      {
        title: "Shop by Fabric Type",
        layout: "grid4",
        items: [
          {
            id: "f-cotton",
            label: "Cotton",
            image: "/images/categories/fabrics/cotton.jpg",
            action: {
              type: "products",
              label: "Cotton Fabric",
              params: { businessCategory: "Fabrics", category: "Cotton" },
            },
          },
          {
            id: "f-denim",
            label: "Denim",
            image: "/images/categories/fabrics/denim.jpg",
            action: {
              type: "products",
              label: "Denim Fabric",
              params: { categorySlug: "denim", businessCategory: "Fabrics", category: "Denim" },
            },
          },
          {
            id: "f-linen",
            label: "Linen",
            image: "/images/categories/fabrics/linen.jpg",
            action: {
              type: "products",
              label: "Linen Fabric",
              params: { businessCategory: "Fabrics", category: "Linen" },
            },
          },
          {
            id: "f-polyester",
            label: "Polyester",
            image: "/images/categories/fabrics/polyester.jpg",
            action: {
              type: "products",
              label: "Polyester Fabric",
              params: { businessCategory: "Fabrics", category: "Polyester" },
            },
          },
          {
            id: "f-viscose",
            label: "Viscose",
            image: "/images/categories/fabrics/viscose.jpg",
            action: {
              type: "products",
              label: "Viscose Fabric",
              params: { businessCategory: "Fabrics", category: "Viscose" },
            },
          },
          {
            id: "f-rayon",
            label: "Rayon",
            image: "/images/categories/fabrics/rayon.jpg",
            action: {
              type: "products",
              label: "Rayon Fabric",
              params: { businessCategory: "Fabrics", category: "Rayon" },
            },
          },
          {
            id: "f-knitted",
            label: "Knitted",
            image: "/images/categories/fabrics/knitted.jpg",
            action: {
              type: "products",
              label: "Knitted Fabrics",
              params: { categorySlug: "knitted-fabrics", businessCategory: "Fabrics", category: "Knitted" },
            },
          },
          {
            id: "f-fleece",
            label: "Fleece",
            image: "/images/categories/fabrics/fleece.jpg",
            action: {
              type: "products",
              label: "Fleece Fabric",
              params: { businessCategory: "Fabrics", category: "Fleece" },
            },
          },
          {
            id: "f-silk",
            label: "Silk",
            image: "/images/categories/fabrics/silk.png",
            action: {
              type: "products",
              label: "Silk Fabric",
              params: { businessCategory: "Fabrics", category: "Silk" },
            },
          },
          {
            id: "f-wool",
            label: "Wool",
            image: "/images/categories/fabrics/wool.png",
            action: {
              type: "products",
              label: "Wool Fabric",
              params: { businessCategory: "Fabrics", category: "Wool" },
            },
          },
          {
            id: "f-nylon",
            label: "Nylon",
            image: "/images/categories/fabrics/nylon.png",
            action: {
              type: "products",
              label: "Nylon Fabric",
              params: { businessCategory: "Fabrics", category: "Nylon" },
            },
          },
          {
            id: "f-woven",
            label: "Woven",
            image: "/images/categories/fabrics/woven.png",
            action: {
              type: "products",
              label: "Woven Fabrics",
              params: { categorySlug: "woven-fabrics", businessCategory: "Fabrics", category: "Woven" },
            },
          },
        ],
      },
      {
        title: "Browse by Use",
        layout: "iconRow4",
        items: [
          {
            id: "fu-apparel",
            label: "Apparel Fabrics",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Apparel Fabrics",
              params: { categorySlug: "woven-fabrics", businessCategory: "Fabrics", category: "Woven" },
            },
          },
          {
            id: "fu-activewear",
            label: "Activewear Fabrics",
            icon: "directions_run",
            action: {
              type: "products",
              label: "Activewear Fabrics",
              params: { categorySlug: "knitted-fabrics", businessCategory: "Fabrics", category: "Knitted" },
            },
          },
          {
            id: "fu-innerwear",
            label: "Innerwear Fabrics",
            icon: "layers",
            action: {
              type: "products",
              label: "Innerwear Fabrics",
              params: { businessCategory: "Fabrics", category: "Cotton" },
            },
          },
          {
            id: "fu-home",
            label: "Home Textiles",
            icon: "bed",
            action: {
              type: "products",
              label: "Home Textiles",
              params: { categorySlug: "home-textiles", category: "Home Textiles" },
            },
          },
        ],
      },
    ],
  },

  // 4. Trims & Accessories
  {
    key: "trims",
    sidebarLabel: "Trims & Accessories",
    headerTitle: "Trims & Accessories",
    showBackArrow: true,
    sidebarImage: "/images/categories/trims.png",
    countCategoryKey: "Trims",
    defaultProductParams: { businessCategory: "Trims" },
    sections: [
      {
        title: "Shop by Trim Type",
        layout: "grid4",
        items: [
          {
            id: "t-zippers",
            label: "Zippers",
            image: "/images/categories/trims/zippers.jpg",
            action: {
              type: "products",
              label: "Zippers",
              params: { businessCategory: "Trims", category: "Zippers" },
            },
          },
          {
            id: "t-buttons",
            label: "Buttons",
            image: "/images/categories/trims/buttons.jpg",
            action: {
              type: "products",
              label: "Buttons",
              params: { businessCategory: "Trims", category: "Buttons" },
            },
          },
          {
            id: "t-labels",
            label: "Labels",
            image: "/images/categories/trims/labels.jpg",
            action: {
              type: "products",
              label: "Labels",
              params: { categorySlug: "labels-and-tags", businessCategory: "Trims", category: "Labels" },
            },
          },
          {
            id: "t-elastic",
            label: "Elastic",
            image: "/images/categories/trims/elastic.jpg",
            action: {
              type: "products",
              label: "Elastic Bands",
              params: { businessCategory: "Trims", category: "Elastic" },
            },
          },
          {
            id: "t-lace",
            label: "Lace",
            image: "/images/categories/trims/lace.jpg",
            action: {
              type: "products",
              label: "Lace",
              params: { categorySlug: "laces-and-ribbons", businessCategory: "Trims", category: "Lace" },
            },
          },
          {
            id: "t-ribbons",
            label: "Ribbons",
            image: "/images/categories/trims/ribbons.jpg",
            action: {
              type: "products",
              label: "Ribbons",
              params: { categorySlug: "laces-and-ribbons", businessCategory: "Trims", category: "Ribbons" },
            },
          },
          {
            id: "t-drawcords",
            label: "Drawcords",
            image: "/images/categories/trims/drawcords.jpg",
            action: {
              type: "products",
              label: "Drawcords",
              params: { businessCategory: "Trims", category: "Drawcords" },
            },
          },
          {
            id: "t-tapes",
            label: "Tapes",
            image: "/images/categories/trims/tapes.jpg",
            action: {
              type: "products",
              label: "Tapes",
              params: { businessCategory: "Trims", category: "Tapes" },
            },
          },
        ],
      },
      {
        title: "Other Accessories",
        layout: "grid4",
        items: [
          {
            id: "t-snaps",
            label: "Snaps",
            image: "/images/categories/trims/snaps.jpg",
            action: {
              type: "products",
              label: "Snaps",
              params: { businessCategory: "Trims", category: "Snaps" },
            },
          },
          {
            id: "t-hooks",
            label: "Hooks",
            image: "/images/categories/trims/hooks.jpg",
            action: {
              type: "products",
              label: "Hooks",
              params: { businessCategory: "Trims", category: "Hooks" },
            },
          },
          {
            id: "t-eyelets",
            label: "Eyelets",
            image: "/images/categories/trims/eyelets.jpg",
            action: {
              type: "products",
              label: "Eyelets",
              params: { businessCategory: "Trims", category: "Eyelets" },
            },
          },
          {
            id: "t-other",
            label: "Other Trims",
            image: "/images/categories/trims/other-trims.jpg",
            action: {
              type: "products",
              label: "Other Trims",
              params: { categorySlug: "textile-accessories", businessCategory: "Trims", category: "Other Trims" },
            },
          },
        ],
      },
    ],
  },

  // 5. Sampling
  {
    key: "sampling",
    sidebarLabel: "Sampling",
    headerTitle: "Sampling",
    showBackArrow: true,
    sidebarImage: "/images/categories/sampling.png",
    countCategoryKey: "Sampling",
    defaultProductParams: { businessCategory: "Sampling" },
    sections: [
      {
        title: "Sampling Services",
        layout: "grid4",
        items: [
          {
            id: "s-proto",
            label: "Proto Sample",
            image: "/images/categories/sampling/proto-sample.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Proto Sample Development" },
          },
          {
            id: "s-fit",
            label: "Fit Sample",
            image: "/images/categories/sampling/fit-sample.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Fit Sample Approval" },
          },
          {
            id: "s-sizeset",
            label: "Size Set",
            image: "/images/categories/sampling/size-set.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Size Set Sampling" },
          },
          {
            id: "s-wash",
            label: "Wash Sample",
            image: "/images/categories/sampling/wash-sample.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Wash & Shrinkage Sample" },
          },
        ],
      },
      {
        title: "Sample Categories",
        layout: "grid4",
        items: [
          {
            id: "sc-tops",
            label: "Tops",
            image: "/images/categories/sampling/tops.jpg",
            action: {
              type: "products",
              label: "Tops Samples",
              params: { businessCategory: "Garments", category: "Tops", q: "T-Shirt" },
            },
          },
          {
            id: "sc-bottoms",
            label: "Bottoms",
            image: "/images/categories/sampling/bottoms.jpg",
            action: {
              type: "products",
              label: "Bottoms Samples",
              params: { businessCategory: "Garments", category: "Bottoms" },
            },
          },
          {
            id: "sc-dresses",
            label: "Dresses",
            image: "/images/categories/sampling/dresses.jpg",
            action: {
              type: "products",
              label: "Dresses Samples",
              params: { categorySlug: "dresses-and-kurtis", businessCategory: "Garments", category: "Dresses" },
            },
          },
          {
            id: "sc-outerwear",
            label: "Outerwear",
            image: "/images/categories/sampling/outerwear.jpg",
            action: {
              type: "products",
              label: "Outerwear Samples",
              params: { categorySlug: "jackets-and-coats", businessCategory: "Garments", category: "Outerwear" },
            },
          },
        ],
      },
      {
        title: "Why Use Our Sampling?",
        layout: "iconRow4",
        items: [
          {
            id: "sy-quick",
            label: "Quick Turnaround",
            icon: "schedule",
            action: {
              type: "service_modal",
              title: "Quick Turnaround Sampling",
              subtitle: "Connect with verified sampling units offering 5–10 day proto & fit sample dispatch.",
              searchTerm: "Sampling",
              businessCategory: "Sampling",
            },
          },
          {
            id: "sy-fit",
            label: "Accurate Fit & Size",
            icon: "straighten",
            action: {
              type: "service_modal",
              title: "Accurate Fit & Size Grading",
              subtitle: "Work directly with experienced pattern masters and garment technicians for graded specs.",
              searchTerm: "Pattern",
              businessCategory: "Sampling",
            },
          },
          {
            id: "sy-prod",
            label: "Production Ready",
            icon: "verified",
            action: {
              type: "service_modal",
              title: "Production-Ready Tech Approval",
              subtitle: "Finalize stitching tolerances, trim BOMs, and shrinkage tests before bulk cutting.",
              searchTerm: "Quality",
              businessCategory: "Garments",
            },
          },
          {
            id: "sy-bulk",
            label: "Bulk Conversion",
            icon: "factory",
            action: {
              type: "products",
              label: "Bulk Garments",
              params: { businessCategory: "Garments", hasPriceTiers: "true" },
            },
          },
        ],
      },
    ],
  },

  // 6. Manufacturing
  {
    key: "manufacturing",
    sidebarLabel: "Manufacturing",
    headerTitle: "Manufacturing",
    showBackArrow: true,
    sidebarIcon: "factory",
    defaultProductParams: { businessCategory: "Garments", customization: "true" },
    sections: [
      {
        title: "Manufacturing Services",
        layout: "grid4",
        items: [
          {
            id: "mfg-cutting",
            label: "Cutting",
            image: "/images/categories/manufacturing/cutting.jpg",
            action: {
              type: "service_modal",
              title: "Precision Fabric Cutting",
              subtitle: "CAD marker planning & automated multi-layer cutting lines for garments.",
              searchTerm: "Cutting",
              businessCategory: "Garments",
            },
          },
          {
            id: "mfg-stitching",
            label: "Stitching",
            image: "/images/categories/manufacturing/stitching.jpg",
            action: {
              type: "service_modal",
              title: "Garment Stitching & Assembly",
              subtitle: "High-speed lockstitch, overlock, and flatlock production lines at scale.",
              searchTerm: "Stitching",
              businessCategory: "Garments",
            },
          },
          {
            id: "mfg-printing",
            label: "Printing",
            image: "/images/categories/manufacturing/printing.jpg",
            action: {
              type: "products",
              label: "Printing Services",
              params: { categorySlug: "printing", category: "Printing" },
            },
          },
          {
            id: "mfg-embroidery",
            label: "Embroidery",
            image: "/images/categories/manufacturing/embroidery.jpg",
            action: {
              type: "products",
              label: "Embroidery Services",
              params: { categorySlug: "embroidery", category: "Embroidery" },
            },
          },
          {
            id: "mfg-washing",
            label: "Washing",
            image: "/images/categories/manufacturing/washing.jpg",
            action: {
              type: "products",
              label: "Washing & Finishing",
              params: { categorySlug: "washing-and-finishing", category: "Washing & Finishing" },
            },
          },
          {
            id: "mfg-finishing",
            label: "Finishing",
            image: "/images/categories/manufacturing/finishing.jpg",
            action: {
              type: "products",
              label: "Finishing Services",
              params: { categorySlug: "washing-and-finishing", category: "Finishing" },
            },
          },
          {
            id: "mfg-packaging",
            label: "Packaging",
            image: "/images/categories/manufacturing/packaging.jpg",
            action: {
              type: "products",
              label: "Apparel Packaging",
              params: { categorySlug: "packaging", category: "Packaging" },
            },
          },
          {
            id: "mfg-privatelabel",
            label: "Private Label",
            image: "/images/categories/manufacturing/private-label.jpg",
            action: {
              type: "products",
              label: "Private Label Manufacturing",
              params: { customization: "true", businessCategory: "Garments" },
            },
          },
        ],
      },
      {
        title: "Production Support",
        layout: "iconRow4",
        items: [
          {
            id: "ps-moq",
            label: "MOQ Flexibility",
            icon: "balance",
            action: { type: "products", label: "Flexible MOQ", params: { sort: "LOW_MOQ" } },
          },
          {
            id: "ps-qc",
            label: "Quality Control",
            icon: "verified_user",
            action: {
              type: "service_modal",
              title: "Inline & Final Quality Control",
              subtitle: "AQL 2.5 garment inspection, fabric GSM verification, and wash-fastness checks.",
              searchTerm: "Garment",
              businessCategory: "Garments",
            },
          },
          {
            id: "ps-ontime",
            label: "On-Time Delivery",
            icon: "local_shipping",
            action: { type: "products", label: "Ready Dispatch Products", params: { stockType: "READY_STOCK" } },
          },
          {
            id: "ps-export",
            label: "Export Support",
            icon: "public",
            action: {
              type: "service_modal",
              title: "Global Export & Compliance",
              subtitle: "FOB / CIF export-ready garment manufacturers with verified factory compliance.",
              searchTerm: "Manufacturer",
              businessCategory: "Garments",
            },
          },
        ],
      },
    ],
  },

  // 7. Men's Wear
  {
    key: "mens-wear",
    sidebarLabel: "Men's Wear",
    headerTitle: "Men's Wear",
    showBackArrow: true,
    sidebarIcon: "checkroom",
    defaultProductParams: { businessCategory: "Garments", gender: "Men" },
    sections: [
      {
        title: "Shop by Category",
        layout: "grid4",
        items: [
          {
            id: "mw-tshirts",
            label: "T-Shirts",
            image: "/images/categories/mens-wear/t-shirts.jpg",
            action: {
              type: "products",
              label: "Men's T-Shirts",
              params: { businessCategory: "Garments", category: "T-Shirts", gender: "Men" },
            },
          },
          {
            id: "mw-shirts",
            label: "Shirts",
            image: "/images/categories/mens-wear/shirts.jpg",
            action: {
              type: "products",
              label: "Men's Shirts",
              params: { businessCategory: "Garments", category: "Shirts", gender: "Men" },
            },
          },
          {
            id: "mw-polo",
            label: "Polo Shirts",
            image: "/images/categories/garments/polo-tshirts.png",
            action: {
              type: "products",
              label: "Men's Polo Shirts",
              params: { businessCategory: "Garments", category: "Polo Shirts", gender: "Men" },
            },
          },
          {
            id: "mw-hoodies",
            label: "Hoodies",
            image: "/images/categories/mens-wear/hoodies.jpg",
            action: {
              type: "products",
              label: "Men's Hoodies",
              params: { businessCategory: "Garments", category: "Hoodies", gender: "Men" },
            },
          },
          {
            id: "mw-sweatshirts",
            label: "Sweatshirts",
            image: "/images/categories/mens-wear/sweatshirts.jpg",
            action: {
              type: "products",
              label: "Men's Sweatshirts",
              params: { businessCategory: "Garments", category: "Sweatshirts", gender: "Men" },
            },
          },
          {
            id: "mw-jackets",
            label: "Jackets",
            image: "/images/categories/mens-wear/jackets.jpg",
            action: {
              type: "products",
              label: "Men's Jackets",
              params: { businessCategory: "Garments", category: "Jackets", gender: "Men" },
            },
          },
          {
            id: "mw-jeans",
            label: "Jeans",
            image: "/images/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Men's Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans", gender: "Men" },
            },
          },
          {
            id: "mw-trousers",
            label: "Trousers",
            image: "/images/categories/mens-wear/trousers.jpg",
            action: {
              type: "products",
              label: "Men's Trousers",
              params: { businessCategory: "Garments", category: "Trousers", gender: "Men" },
            },
          },
          {
            id: "mw-shorts",
            label: "Shorts",
            image: "/images/categories/mens-wear/shorts.jpg",
            action: {
              type: "products",
              label: "Men's Shorts",
              params: { businessCategory: "Garments", category: "Shorts", gender: "Men" },
            },
          },
          {
            id: "mw-trackpants",
            label: "Track Pants",
            icon: "directions_run",
            action: {
              type: "products",
              label: "Men's Track Pants",
              params: { categorySlug: "sportswear-and-activewear", businessCategory: "Garments", category: "Track Pants", gender: "Men" },
            },
          },
          {
            id: "mw-suits",
            label: "Suits",
            icon: "business_center",
            action: {
              type: "products",
              label: "Men's Suits",
              params: { categorySlug: "formal-wear", businessCategory: "Garments", category: "Suits", gender: "Men" },
            },
          },
          {
            id: "mw-blazers",
            label: "Blazers",
            icon: "dry_cleaning",
            action: {
              type: "products",
              label: "Men's Blazers",
              params: { businessCategory: "Garments", category: "Blazers", gender: "Men" },
            },
          },
          {
            id: "mw-ethnic",
            label: "Ethnic Wear",
            icon: "auto_awesome",
            action: {
              type: "products",
              label: "Men's Ethnic Wear",
              params: { categorySlug: "ethnic-wear", businessCategory: "Garments", category: "Ethnic Wear", gender: "Men" },
            },
          },
          {
            id: "mw-innerwear",
            label: "Innerwear",
            icon: "layers",
            action: {
              type: "products",
              label: "Men's Innerwear",
              params: { categorySlug: "innerwear-and-loungewear", businessCategory: "Garments", category: "Innerwear", gender: "Men" },
            },
          },
          {
            id: "mw-winter",
            label: "Winter Wear",
            image: "/images/categories/mens-wear/winter-wear.jpg",
            action: {
              type: "products",
              label: "Men's Winter Wear",
              params: { categorySlug: "winter-wear", businessCategory: "Garments", category: "Winter Wear", gender: "Men" },
            },
          },
          {
            id: "mw-uniforms",
            label: "Uniforms",
            icon: "badge",
            action: {
              type: "products",
              label: "Men's Uniforms",
              params: { categorySlug: "uniforms-and-workwear", businessCategory: "Garments", category: "Uniforms", gender: "Men" },
            },
          },
        ],
      },
      {
        title: "Shop by Collection",
        layout: "grid4",
        items: [
          {
            id: "mwc-casual",
            label: "Casual Wear",
            image: "/images/categories/mens-wear/casual-wear.jpg",
            action: {
              type: "products",
              label: "Men's Casual Wear",
              params: { businessCategory: "Garments", category: "Casual Wear", gender: "Men" },
            },
          },
          {
            id: "mwc-work",
            label: "Workwear",
            icon: "work_outline",
            action: {
              type: "products",
              label: "Men's Workwear",
              params: { businessCategory: "Garments", category: "Workwear", gender: "Men" },
            },
          },
          {
            id: "mwc-sport",
            label: "Sportswear",
            icon: "sports",
            action: {
              type: "products",
              label: "Men's Sportswear",
              params: { businessCategory: "Garments", category: "Sportswear", gender: "Men" },
            },
          },
          {
            id: "mwc-ethnic",
            label: "Ethnic Wear",
            icon: "celebration",
            action: {
              type: "products",
              label: "Men's Ethnic Wear",
              params: { businessCategory: "Garments", category: "Ethnic Wear", gender: "Men" },
            },
          },
        ],
      },
    ],
  },

  // 8. Women's Wear
  {
    key: "womens-wear",
    sidebarLabel: "Women's Wear",
    headerTitle: "Women's Wear",
    showBackArrow: true,
    sidebarIcon: "woman",
    defaultProductParams: { businessCategory: "Garments", gender: "Women" },
    sections: [
      {
        title: "Shop by Category",
        layout: "grid4",
        items: [
          {
            id: "ww-kurtis",
            label: "Kurtis",
            image: "/images/categories/womens-wear/kurtis.jpg",
            action: {
              type: "products",
              label: "Kurtis",
              params: { businessCategory: "Garments", category: "Kurtis", gender: "Women" },
            },
          },
          {
            id: "ww-dresses",
            label: "Dresses",
            image: "/images/categories/womens-wear/dresses.jpg",
            action: {
              type: "products",
              label: "Dresses",
              params: { businessCategory: "Garments", category: "Dresses", gender: "Women" },
            },
          },
          {
            id: "ww-tops",
            label: "Tops",
            image: "/images/categories/womens-wear/tops.jpg",
            action: {
              type: "products",
              label: "Tops",
              params: { businessCategory: "Garments", category: "Tops", gender: "Women" },
            },
          },
          {
            id: "ww-coords",
            label: "Co-ords",
            image: "/images/categories/womens-wear/co-ords.jpg",
            action: {
              type: "products",
              label: "Co-ords",
              params: { businessCategory: "Garments", category: "Co-ords", gender: "Women" },
            },
          },
          {
            id: "ww-skirts",
            label: "Skirts",
            image: "/images/categories/womens-wear/skirts.jpg",
            action: {
              type: "products",
              label: "Skirts",
              params: { businessCategory: "Garments", category: "Skirts", gender: "Women" },
            },
          },
          {
            id: "ww-jeans",
            label: "Jeans",
            image: "/images/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Women's Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans", gender: "Women" },
            },
          },
          {
            id: "ww-trousers",
            label: "Trousers",
            image: "/images/categories/womens-wear/trousers.jpg",
            action: {
              type: "products",
              label: "Women's Trousers",
              params: { businessCategory: "Garments", category: "Trousers", gender: "Women" },
            },
          },
          {
            id: "ww-tshirts",
            label: "T-Shirts",
            image: "/images/categories/garments/tshirts-icon.png",
            action: {
              type: "products",
              label: "Women's T-Shirts",
              params: { businessCategory: "Garments", category: "T-Shirts", gender: "Women" },
            },
          },
          {
            id: "ww-shirts",
            label: "Shirts",
            image: "/images/categories/garments/shirt-icon.png",
            action: {
              type: "products",
              label: "Women's Shirts",
              params: { businessCategory: "Garments", category: "Shirts", gender: "Women" },
            },
          },
          {
            id: "ww-hoodies",
            label: "Hoodies",
            image: "/images/categories/garments/hoodies-icon.png",
            action: {
              type: "products",
              label: "Women's Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies", gender: "Women" },
            },
          },
          {
            id: "ww-jackets",
            label: "Jackets",
            image: "/images/categories/womens-wear/jackets.jpg",
            action: {
              type: "products",
              label: "Women's Jackets",
              params: { businessCategory: "Garments", category: "Jackets", gender: "Women" },
            },
          },
          {
            id: "ww-ethnic",
            label: "Ethnic Wear",
            image: "/images/categories/womens-wear/ethnic-wear.jpg",
            action: {
              type: "products",
              label: "Women's Ethnic Wear",
              params: { businessCategory: "Garments", category: "Ethnic Wear", gender: "Women" },
            },
          },
        ],
      },
      {
        title: "Shop by Collection",
        layout: "grid4",
        items: [
          {
            id: "wwc-casual",
            label: "Casual",
            image: "/images/categories/womens-wear/casual.jpg",
            action: {
              type: "products",
              label: "Women's Casual",
              params: { businessCategory: "Garments", category: "Casual", gender: "Women" },
            },
          },
          {
            id: "wwc-office",
            label: "Office Wear",
            image: "/images/categories/womens-wear/office-wear.jpg",
            action: {
              type: "products",
              label: "Office Wear",
              params: { businessCategory: "Garments", category: "Office Wear", gender: "Women" },
            },
          },
          {
            id: "wwc-party",
            label: "Party Wear",
            image: "/images/categories/womens-wear/party-wear.jpg",
            action: {
              type: "products",
              label: "Party Wear",
              params: { businessCategory: "Garments", category: "Party Wear", gender: "Women" },
            },
          },
          {
            id: "wwc-fusion",
            label: "Fusion Wear",
            image: "/images/categories/womens-wear/fusion-wear.jpg",
            action: {
              type: "products",
              label: "Fusion Wear",
              params: { businessCategory: "Garments", category: "Fusion Wear", gender: "Women" },
            },
          },
        ],
      },
    ],
  },

  // 9. Kids Wear
  {
    key: "kids-wear",
    sidebarLabel: "Kids Wear",
    headerTitle: "Kids Wear",
    showBackArrow: true,
    sidebarIcon: "child_care",
    defaultProductParams: { categorySlug: "kids-wear", businessCategory: "Garments" },
    sections: [
      {
        title: "Shop by Category",
        layout: "grid4",
        items: [
          {
            id: "kw-btshirts",
            label: "Boys T-Shirts",
            image: "/images/categories/kids-wear/boys-tshirts.jpg",
            action: {
              type: "products",
              label: "Boys T-Shirts",
              params: { businessCategory: "Garments", category: "Boys T-Shirts" },
            },
          },
          {
            id: "kw-bshirts",
            label: "Boys Shirts",
            image: "/images/categories/kids-wear/boys-shirts.jpg",
            action: {
              type: "products",
              label: "Boys Shirts",
              params: { businessCategory: "Garments", category: "Boys Shirts" },
            },
          },
          {
            id: "kw-bsets",
            label: "Boys Sets",
            image: "/images/categories/kids-wear/boys-sets.jpg",
            action: {
              type: "products",
              label: "Boys Sets",
              params: { businessCategory: "Garments", category: "Boys Sets" },
            },
          },
          {
            id: "kw-gdresses",
            label: "Girls Dresses",
            image: "/images/categories/kids-wear/girls-dresses.jpg",
            action: {
              type: "products",
              label: "Girls Dresses",
              params: { businessCategory: "Garments", category: "Girls Dresses" },
            },
          },
          {
            id: "kw-gtops",
            label: "Girls Tops",
            image: "/images/categories/kids-wear/girls-tops.jpg",
            action: {
              type: "products",
              label: "Girls Tops",
              params: { businessCategory: "Garments", category: "Girls Tops" },
            },
          },
          {
            id: "kw-gsets",
            label: "Girls Sets",
            image: "/images/categories/kids-wear/girls-sets.jpg",
            action: {
              type: "products",
              label: "Girls Sets",
              params: { businessCategory: "Garments", category: "Girls Sets" },
            },
          },
          {
            id: "kw-uniforms",
            label: "School Uniforms",
            icon: "school",
            action: {
              type: "products",
              label: "School Uniforms",
              params: { businessCategory: "Garments", category: "School Uniforms" },
            },
          },
          {
            id: "kw-hoodies",
            label: "Hoodies",
            image: "/images/categories/garments/hoodies-icon.png",
            action: {
              type: "products",
              label: "Kids Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies", gender: "Kids" },
            },
          },
          {
            id: "kw-jeans",
            label: "Jeans",
            image: "/images/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Kids Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans", gender: "Kids" },
            },
          },
          {
            id: "kw-baby",
            label: "Baby Clothing",
            icon: "stroller",
            action: {
              type: "products",
              label: "Baby Clothing",
              params: { categorySlug: "baby-clothing", businessCategory: "Garments", category: "Baby Clothing" },
            },
          },
          {
            id: "kw-winter",
            label: "Winter Wear",
            image: "/images/categories/kids-wear/winter-wear.jpg",
            action: {
              type: "products",
              label: "Kids Winter Wear",
              params: { categorySlug: "winter-wear", businessCategory: "Garments", category: "Winter Wear" },
            },
          },
          {
            id: "kw-nightwear",
            label: "Nightwear",
            icon: "nightlight",
            action: {
              type: "products",
              label: "Kids Nightwear",
              params: { categorySlug: "nightwear", businessCategory: "Garments", category: "Nightwear", gender: "Kids" },
            },
          },
        ],
      },
      {
        title: "Shop by Age",
        layout: "grid4",
        items: [
          {
            id: "kwa-0-2",
            label: "0–2 Years",
            icon: "child_friendly",
            action: {
              type: "products",
              label: "0–2 Years Kids",
              params: { categorySlug: "baby-clothing", businessCategory: "Garments", category: "Baby Clothing" },
            },
          },
          {
            id: "kwa-3-5",
            label: "3–5 Years",
            icon: "toys",
            action: {
              type: "products",
              label: "3–5 Years Kids",
              params: { categorySlug: "kids-wear", businessCategory: "Garments", category: "Kidswear" },
            },
          },
          {
            id: "kwa-6-9",
            label: "6–9 Years",
            image: "/images/categories/kids-wear/age-6-9.jpg",
            action: {
              type: "products",
              label: "6–9 Years Kids",
              params: { categorySlug: "kids-wear", businessCategory: "Garments", category: "Kidswear" },
            },
          },
          {
            id: "kwa-10-14",
            label: "10–14 Years",
            image: "/images/categories/kids-wear/age-10-14.jpg",
            action: {
              type: "products",
              label: "10–14 Years Youth",
              params: { businessCategory: "Garments", category: "T-Shirts" },
            },
          },
        ],
      },
    ],
  },

  // 10. Unisex
  {
    key: "unisex",
    sidebarLabel: "Unisex",
    headerTitle: "Unisex Wear",
    showBackArrow: true,
    sidebarIcon: "groups",
    defaultProductParams: { businessCategory: "Garments", gender: "Unisex" },
    sections: [
      {
        title: "Shop by Category",
        layout: "grid4",
        items: [
          {
            id: "ux-tshirts",
            label: "T-Shirts",
            image: "/images/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "Unisex T-Shirts",
              params: { businessCategory: "Garments", category: "T-Shirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-hoodies",
            label: "Hoodies",
            image: "/images/categories/garments/hoodies.jpg",
            action: {
              type: "products",
              label: "Unisex Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies", gender: "Unisex" },
            },
          },
          {
            id: "ux-sweatshirts",
            label: "Sweatshirts",
            image: "/images/categories/garments/sweatshirts.jpg",
            action: {
              type: "products",
              label: "Unisex Sweatshirts",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Sweatshirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-polo",
            label: "Polo Shirts",
            image: "/images/categories/garments/polo-shirts.jpg",
            action: {
              type: "products",
              label: "Unisex Polo Shirts",
              params: { businessCategory: "Garments", category: "Polo Shirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-jackets",
            label: "Jackets",
            image: "/images/categories/garments/jackets.jpg",
            action: {
              type: "products",
              label: "Unisex Jackets",
              params: { businessCategory: "Garments", category: "Jackets", gender: "Unisex" },
            },
          },
          {
            id: "ux-trackpants",
            label: "Track Pants",
            icon: "directions_run",
            action: {
              type: "products",
              label: "Unisex Track Pants",
              params: { categorySlug: "sportswear-and-activewear", businessCategory: "Garments", category: "Track Pants", gender: "Unisex" },
            },
          },
          {
            id: "ux-shorts",
            label: "Shorts",
            image: "/images/categories/garments/shorts.png",
            action: {
              type: "products",
              label: "Unisex Shorts",
              params: { businessCategory: "Garments", category: "Shorts", gender: "Unisex" },
            },
          },
          {
            id: "ux-uniforms",
            label: "Uniforms",
            icon: "badge",
            action: {
              type: "products",
              label: "Unisex Uniforms",
              params: { categorySlug: "uniforms-and-workwear", businessCategory: "Garments", category: "Uniforms", gender: "Unisex" },
            },
          },
        ],
      },
      {
        title: "Shop by Collection",
        layout: "grid4",
        items: [
          {
            id: "uxc-casual",
            label: "Streetwear",
            image: "/images/categories/mens-wear/casual-wear.jpg",
            action: {
              type: "products",
              label: "Unisex Streetwear",
              params: { businessCategory: "Garments", category: "Hoodies", gender: "Unisex" },
            },
          },
          {
            id: "uxc-active",
            label: "Athleisure",
            icon: "sports",
            action: {
              type: "products",
              label: "Unisex Athleisure",
              params: { categorySlug: "sportswear-and-activewear", businessCategory: "Garments", gender: "Unisex" },
            },
          },
          {
            id: "uxc-work",
            label: "Corporate Wear",
            icon: "work_outline",
            action: {
              type: "products",
              label: "Unisex Workwear",
              params: { categorySlug: "uniforms-and-workwear", businessCategory: "Garments", gender: "Unisex" },
            },
          },
          {
            id: "uxc-winter",
            label: "Winter Fleece",
            image: "/images/categories/mens-wear/winter-wear.jpg",
            action: {
              type: "products",
              label: "Unisex Winter Wear",
              params: { categorySlug: "winter-wear", businessCategory: "Garments", gender: "Unisex" },
            },
          },
        ],
      },
    ],
  },

  // 11. More
  {
    key: "more",
    sidebarLabel: "More",
    headerTitle: "More",
    showBackArrow: true,
    sidebarIcon: "grid_view",
    defaultProductParams: { sort: "RECOMMENDED" },
    sections: [
      {
        title: "Additional Categories",
        layout: "grid4",
        items: [
          {
            id: "more-sustainable",
            label: "Sustainable Fabrics",
            icon: "eco",
            action: {
              type: "products",
              label: "Sustainable Fabrics",
              params: { categorySlug: "sustainable-materials", category: "Sustainable Materials" },
            },
          },
          {
            id: "more-custom",
            label: "Custom Manufacturing",
            icon: "settings",
            action: {
              type: "products",
              label: "Custom Manufacturing",
              params: { customization: "true" },
            },
          },
          {
            id: "more-private",
            label: "Private Label",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Private Label",
              params: { customization: "true", businessCategory: "Garments" },
            },
          },
          {
            id: "more-bulk",
            label: "Bulk Orders",
            icon: "inventory_2",
            action: {
              type: "products",
              label: "Bulk Orders",
              params: { hasPriceTiers: "true", sort: "POPULAR" },
            },
          },
          {
            id: "more-designer",
            label: "Designer Fabrics",
            icon: "content_cut",
            action: {
              type: "products",
              label: "Designer Fabrics",
              params: { categorySlug: "fabrics", businessCategory: "Fabrics", category: "Fabrics" },
            },
          },
          {
            id: "more-techpacks",
            label: "Tech Packs",
            icon: "description",
            action: {
              type: "service_modal",
              title: "Tech Pack Development",
              subtitle: "Turn sketches into measurement charts, POM grading tables, and trim BOMs for factories.",
              searchTerm: "Sampling",
              businessCategory: "Sampling",
            },
          },
          {
            id: "more-cad",
            label: "CAD / Pattern Making",
            icon: "straighten",
            action: {
              type: "service_modal",
              title: "CAD & Digital Pattern Making",
              subtitle: "Work with verified CAD technicians for digitized grading markers and DXF patterns.",
              searchTerm: "Pattern",
              businessCategory: "Sampling",
            },
          },
          {
            id: "more-packaging",
            label: "Packaging Solutions",
            icon: "local_shipping",
            action: {
              type: "products",
              label: "Packaging Solutions",
              params: { categorySlug: "packaging", category: "Packaging" },
            },
          },
          {
            id: "more-qc",
            label: "Quality Inspection",
            icon: "verified_user",
            action: {
              type: "service_modal",
              title: "Pre-Shipment Quality Inspection",
              subtitle: "Factory audits, inline garment defect tracking, and AQL inspection before dispatch.",
              searchTerm: "Quality",
              businessCategory: "Garments",
            },
          },
          {
            id: "more-testing",
            label: "Fabric Testing",
            icon: "science",
            action: {
              type: "service_modal",
              title: "Lab Fabric Testing",
              subtitle: "GSM verification, tear strength, shrinkage, and colorfastness checks for bulk fabric.",
              searchTerm: "Cotton",
              businessCategory: "Fabrics",
            },
          },
          {
            id: "more-compliance",
            label: "Compliance & Certifications",
            icon: "workspace_premium",
            action: {
              type: "service_modal",
              title: "Verified Supplier Compliance",
              subtitle: "Source from OEKO-TEX, GOTS, ISO, and BSCI verified textile & garment factories.",
              searchTerm: "Garment",
              businessCategory: "Garments",
            },
          },
          {
            id: "more-consult",
            label: "Consultation & Support",
            icon: "support_agent",
            action: { type: "rfq", category: "Garments", productName: "Sourcing Consultation RFQ" },
          },
        ],
      },
    ],
  },
];

export function resolveCategoryScreenKey(value?: string | null): CategoryScreenKey {
  const key = String(value || "").trim().toLowerCase();
  const match = CATEGORY_MODULE_SCREENS.find((item) => item.key === key);
  return match ? match.key : "all-categories";
}

/**
 * Maps any homepage category/subcategory circle selection to its dedicated Categories page target.
 */
export function mapHomeCategoryToRoute(cat: MarketplaceCategory): {
  tab: CategoryScreenKey;
  subcategory?: string;
} {
  const slug = String(cat.slug || "").toLowerCase();
  const filterVal = String(cat.filterValue || cat.name || "").trim();

  if (slug === "all-categories") return { tab: "all-categories" };
  if (slug === "garments") return { tab: "garments" };
  if (slug === "fabrics") return { tab: "fabrics" };
  if (slug === "trims") return { tab: "trims" };
  if (slug === "sampling") return { tab: "sampling" };
  if (slug === "mens-wear" || slug === "men") return { tab: "mens-wear" };
  if (slug === "womens-wear" || slug === "women") return { tab: "womens-wear" };
  if (slug === "kids-wear" || slug === "kids") return { tab: "kids-wear" };
  if (slug === "unisex") return { tab: "unisex" };

  if (
    slug === "printing" ||
    slug === "embroidery" ||
    slug === "washing-and-finishing" ||
    slug === "packaging" ||
    slug === "textile-machinery"
  ) {
    return { tab: "manufacturing", subcategory: filterVal };
  }

  if (
    slug === "labels-and-tags" ||
    slug === "buttons-and-zippers" ||
    slug === "laces-and-ribbons" ||
    slug === "textile-accessories"
  ) {
    return { tab: "trims", subcategory: filterVal };
  }

  if (
    slug === "denim" ||
    slug === "knitted-fabrics" ||
    slug === "woven-fabrics" ||
    slug === "home-textiles" ||
    slug === "leather-and-synthetic"
  ) {
    return { tab: "fabrics", subcategory: filterVal };
  }

  if (slug === "sustainable-materials") {
    return { tab: "more", subcategory: "Sustainable Fabrics" };
  }

  // Secondary apparel circles (T-Shirts, Shirts, Hoodies, Dresses & Kurtis, etc.)
  if (slug === "dresses-and-kurtis" || slug === "ethnic-wear") {
    return { tab: "womens-wear", subcategory: filterVal };
  }

  if (slug === "winter-wear") {
    return { tab: "kids-wear", subcategory: "Winter Wear" };
  }

  if (cat.filterType === "BUSINESS_CATEGORY") {
    const lowerBiz = filterVal.toLowerCase();
    if (lowerBiz.includes("fabric")) return { tab: "fabrics" };
    if (lowerBiz.includes("trim")) return { tab: "trims" };
    if (lowerBiz.includes("sampl")) return { tab: "sampling" };
    return { tab: "garments" };
  }

  return { tab: "garments", subcategory: filterVal };
}
