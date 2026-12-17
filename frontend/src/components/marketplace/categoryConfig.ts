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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Shirts",
              params: { categorySlug: "shirts", businessCategory: "Garments", category: "Shirts" },
            },
          },
          {
            id: "pop-hoodies",
            label: "Hoodies",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486852/stitchgrid/static/frontend/frontend/categories/garments/hoodies.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486801/stitchgrid/static/frontend/frontend/categories/fabrics.png",
            action: {
              type: "products",
              label: "Fabrics",
              params: { categorySlug: "fabrics", businessCategory: "Fabrics", category: "Fabrics" },
            },
          },
          {
            id: "pop-trims",
            label: "Trims",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486900/stitchgrid/static/frontend/frontend/categories/trims/zippers.jpg",
            action: {
              type: "products",
              label: "Trims",
              params: { categorySlug: "trims", businessCategory: "Trims", category: "Trims" },
            },
          },
          {
            id: "pop-sampling",
            label: "Sampling",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486820/stitchgrid/static/frontend/frontend/categories/sampling.png",
            action: {
              type: "products",
              label: "Sampling",
              params: { businessCategory: "Sampling", category: "Sampling" },
            },
          },
          {
            id: "pop-manufacturing",
            label: "Manufacturing",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486877/stitchgrid/static/frontend/frontend/categories/manufacturing/stitching.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486886/stitchgrid/static/frontend/frontend/categories/more/segment-men.jpg",
            action: {
              type: "products",
              label: "Men's Wear",
              params: { categorySlug: "mens-wear", businessCategory: "Garments", gender: "Men" },
            },
          },
          {
            id: "seg-women",
            label: "Women's Wear",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486889/stitchgrid/static/frontend/frontend/categories/more/segment-women.jpg",
            action: {
              type: "products",
              label: "Women's Wear",
              params: { categorySlug: "womens-wear", businessCategory: "Garments", gender: "Women" },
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
    sidebarImage: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486803/stitchgrid/static/frontend/frontend/categories/garments.png",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "T-Shirts",
              params: { categorySlug: "t-shirts", businessCategory: "Garments", category: "T-Shirts" },
            },
          },
          {
            id: "g-shirts",
            label: "Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Shirts",
              params: { categorySlug: "shirts", businessCategory: "Garments", category: "Shirts" },
            },
          },
          {
            id: "g-hoodies",
            label: "Hoodies",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486852/stitchgrid/static/frontend/frontend/categories/garments/hoodies.jpg",
            action: {
              type: "products",
              label: "Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies" },
            },
          },
          {
            id: "g-polo",
            label: "Polo Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486855/stitchgrid/static/frontend/frontend/categories/garments/polo-shirts.jpg",
            action: {
              type: "products",
              label: "Polo Shirts",
              params: { businessCategory: "Garments", category: "Polo Shirts" },
            },
          },
          {
            id: "g-sweatshirts",
            label: "Sweatshirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486861/stitchgrid/static/frontend/frontend/categories/garments/sweatshirts.jpg",
            action: {
              type: "products",
              label: "Sweatshirts",
              params: { businessCategory: "Garments", category: "Sweatshirts" },
            },
          },
          {
            id: "g-jackets",
            label: "Jackets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans" },
            },
          },
          {
            id: "g-trousers",
            label: "Trousers",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486863/stitchgrid/static/frontend/frontend/categories/garments/trousers.png",
            action: {
              type: "products",
              label: "Trousers",
              params: { businessCategory: "Garments", category: "Trousers" },
            },
          },
          {
            id: "g-dresses",
            label: "Dresses & Kurtis",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486798/stitchgrid/static/frontend/frontend/categories/dresses-and-kurtis.png",
            action: {
              type: "products",
              label: "Dresses & Kurtis",
              params: { categorySlug: "dresses-and-kurtis", businessCategory: "Garments", category: "Dresses & Kurtis" },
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
          {
            id: "g-tops",
            label: "Tops",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Tops",
              params: { businessCategory: "Garments", category: "Tops" },
            },
          },
          {
            id: "g-shorts",
            label: "Shorts",
            icon: "apparel",
            action: {
              type: "products",
              label: "Shorts",
              params: { businessCategory: "Garments", category: "Shorts" },
            },
          },
          {
            id: "g-skirts",
            label: "Skirts",
            icon: "woman",
            action: {
              type: "products",
              label: "Skirts",
              params: { businessCategory: "Garments", category: "Skirts" },
            },
          },
          {
            id: "g-leggings",
            label: "Leggings",
            icon: "fitness_center",
            action: {
              type: "products",
              label: "Leggings",
              params: { businessCategory: "Garments", category: "Leggings" },
            },
          },
          {
            id: "g-joggers",
            label: "Joggers",
            icon: "directions_run",
            action: {
              type: "products",
              label: "Joggers",
              params: { businessCategory: "Garments", category: "Joggers" },
            },
          },
          {
            id: "g-cargo-pants",
            label: "Cargo Pants",
            icon: "work",
            action: {
              type: "products",
              label: "Cargo Pants",
              params: { businessCategory: "Garments", category: "Cargo Pants" },
            },
          },
          {
            id: "g-track-pants",
            label: "Track Pants",
            icon: "sports",
            action: {
              type: "products",
              label: "Track Pants",
              params: { businessCategory: "Garments", category: "Track Pants" },
            },
          },
          {
            id: "g-sweaters",
            label: "Sweaters",
            icon: "ac_unit",
            action: {
              type: "products",
              label: "Sweaters",
              params: { businessCategory: "Garments", category: "Sweaters" },
            },
          },
          {
            id: "g-cardigans",
            label: "Cardigans",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Cardigans",
              params: { businessCategory: "Garments", category: "Cardigans" },
            },
          },
          {
            id: "g-coats",
            label: "Coats",
            icon: "ac_unit",
            action: {
              type: "products",
              label: "Coats",
              params: { businessCategory: "Garments", category: "Coats" },
            },
          },
          {
            id: "g-suits",
            label: "Suits",
            icon: "business_center",
            action: {
              type: "products",
              label: "Suits",
              params: { businessCategory: "Garments", category: "Suits" },
            },
          },
          {
            id: "g-ethnic",
            label: "Ethnic Wear",
            icon: "festival",
            action: {
              type: "products",
              label: "Ethnic Wear",
              params: { businessCategory: "Garments", category: "Ethnic Wear" },
            },
          },
          {
            id: "g-activewear",
            label: "Activewear",
            icon: "fitness_center",
            action: {
              type: "products",
              label: "Activewear",
              params: { businessCategory: "Garments", category: "Activewear" },
            },
          },
          {
            id: "g-sportswear",
            label: "Sportswear",
            icon: "sports",
            action: {
              type: "products",
              label: "Sportswear",
              params: { businessCategory: "Garments", category: "Sportswear" },
            },
          },
          {
            id: "g-innerwear",
            label: "Innerwear",
            icon: "apparel",
            action: {
              type: "products",
              label: "Innerwear",
              params: { businessCategory: "Garments", category: "Innerwear" },
            },
          },
          {
            id: "g-nightwear",
            label: "Nightwear",
            icon: "bedtime",
            action: {
              type: "products",
              label: "Nightwear",
              params: { businessCategory: "Garments", category: "Nightwear" },
            },
          },
          {
            id: "g-coords",
            label: "Co-ord Sets",
            icon: "styler",
            action: {
              type: "products",
              label: "Co-ord Sets",
              params: { businessCategory: "Garments", category: "Co-ord Sets" },
            },
          },
          {
            id: "g-tank-tops",
            label: "Tank Tops",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Tank Tops",
              params: { businessCategory: "Garments", category: "Tank Tops" },
            },
          },
          {
            id: "g-jumpsuits",
            label: "Jumpsuits",
            icon: "apparel",
            action: {
              type: "products",
              label: "Jumpsuits",
              params: { businessCategory: "Garments", category: "Jumpsuits" },
            },
          },
          {
            id: "g-overalls",
            label: "Overalls",
            icon: "apparel",
            action: {
              type: "products",
              label: "Overalls",
              params: { businessCategory: "Garments", category: "Overalls" },
            },
          },
          {
            id: "g-swimwear",
            label: "Swimwear",
            icon: "pool",
            action: {
              type: "products",
              label: "Swimwear",
              params: { businessCategory: "Garments", category: "Swimwear" },
            },
          },
          {
            id: "g-maternity",
            label: "Maternity Wear",
            icon: "pregnant_woman",
            action: {
              type: "products",
              label: "Maternity Wear",
              params: { businessCategory: "Garments", category: "Maternity Wear" },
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
    sidebarImage: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486801/stitchgrid/static/frontend/frontend/categories/fabrics.png",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486838/stitchgrid/static/frontend/frontend/categories/fabrics/cotton.jpg",
            action: {
              type: "products",
              label: "Cotton Fabric",
              params: { businessCategory: "Fabrics", category: "Cotton" },
            },
          },
          {
            id: "f-denim",
            label: "Denim",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486839/stitchgrid/static/frontend/frontend/categories/fabrics/denim.jpg",
            action: {
              type: "products",
              label: "Denim Fabric",
              params: { categorySlug: "denim", businessCategory: "Fabrics", category: "Denim" },
            },
          },
          {
            id: "f-linen",
            label: "Linen",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486842/stitchgrid/static/frontend/frontend/categories/fabrics/linen.jpg",
            action: {
              type: "products",
              label: "Linen Fabric",
              params: { businessCategory: "Fabrics", category: "Linen" },
            },
          },
          {
            id: "f-polyester",
            label: "Polyester",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486845/stitchgrid/static/frontend/frontend/categories/fabrics/polyester.jpg",
            action: {
              type: "products",
              label: "Polyester Fabric",
              params: { businessCategory: "Fabrics", category: "Polyester" },
            },
          },
          {
            id: "f-viscose",
            label: "Viscose",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486848/stitchgrid/static/frontend/frontend/categories/fabrics/viscose.jpg",
            action: {
              type: "products",
              label: "Viscose Fabric",
              params: { businessCategory: "Fabrics", category: "Viscose" },
            },
          },
          {
            id: "f-rayon",
            label: "Rayon",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486846/stitchgrid/static/frontend/frontend/categories/fabrics/rayon.jpg",
            action: {
              type: "products",
              label: "Rayon Fabric",
              params: { businessCategory: "Fabrics", category: "Rayon" },
            },
          },
          {
            id: "f-knitted",
            label: "Knitted",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486841/stitchgrid/static/frontend/frontend/categories/fabrics/knitted.jpg",
            action: {
              type: "products",
              label: "Knitted Fabrics",
              params: { categorySlug: "knitted-fabrics", businessCategory: "Fabrics", category: "Knitted" },
            },
          },
          {
            id: "f-fleece",
            label: "Fleece",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486840/stitchgrid/static/frontend/frontend/categories/fabrics/fleece.jpg",
            action: {
              type: "products",
              label: "Fleece Fabric",
              params: { businessCategory: "Fabrics", category: "Fleece" },
            },
          },
          {
            id: "f-silk",
            label: "Silk",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486847/stitchgrid/static/frontend/frontend/categories/fabrics/silk.png",
            action: {
              type: "products",
              label: "Silk Fabric",
              params: { businessCategory: "Fabrics", category: "Silk" },
            },
          },
          {
            id: "f-wool",
            label: "Wool",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486849/stitchgrid/static/frontend/frontend/categories/fabrics/wool.png",
            action: {
              type: "products",
              label: "Wool Fabric",
              params: { businessCategory: "Fabrics", category: "Wool" },
            },
          },
          {
            id: "f-nylon",
            label: "Nylon",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486843/stitchgrid/static/frontend/frontend/categories/fabrics/nylon.png",
            action: {
              type: "products",
              label: "Nylon Fabric",
              params: { businessCategory: "Fabrics", category: "Nylon" },
            },
          },
          {
            id: "f-woven",
            label: "Woven",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486850/stitchgrid/static/frontend/frontend/categories/fabrics/woven.png",
            action: {
              type: "products",
              label: "Woven Fabrics",
              params: { categorySlug: "woven-fabrics", businessCategory: "Fabrics", category: "Woven" },
            },
          },
          {
            id: "f-blended",
            label: "Blended Fabrics",
            icon: "layers",
            action: {
              type: "products",
              label: "Blended Fabrics",
              params: { businessCategory: "Fabrics", category: "Blended Fabrics" },
            },
          },
          {
            id: "f-spandex",
            label: "Spandex / Elastane",
            icon: "expand",
            action: {
              type: "products",
              label: "Spandex / Elastane Fabric",
              params: { businessCategory: "Fabrics", category: "Spandex / Elastane" },
            },
          },
          {
            id: "f-satin",
            label: "Satin",
            icon: "texture",
            action: {
              type: "products",
              label: "Satin Fabric",
              params: { businessCategory: "Fabrics", category: "Satin" },
            },
          },
          {
            id: "f-chiffon",
            label: "Chiffon",
            icon: "layers",
            action: {
              type: "products",
              label: "Chiffon Fabric",
              params: { businessCategory: "Fabrics", category: "Chiffon" },
            },
          },
          {
            id: "f-georgette",
            label: "Georgette",
            icon: "layers",
            action: {
              type: "products",
              label: "Georgette Fabric",
              params: { businessCategory: "Fabrics", category: "Georgette" },
            },
          },
          {
            id: "f-organza",
            label: "Organza",
            icon: "layers",
            action: {
              type: "products",
              label: "Organza Fabric",
              params: { businessCategory: "Fabrics", category: "Organza" },
            },
          },
          {
            id: "f-crepe",
            label: "Crepe",
            icon: "texture",
            action: {
              type: "products",
              label: "Crepe Fabric",
              params: { businessCategory: "Fabrics", category: "Crepe" },
            },
          },
          {
            id: "f-twill",
            label: "Twill",
            icon: "texture",
            action: {
              type: "products",
              label: "Twill Fabric",
              params: { businessCategory: "Fabrics", category: "Twill" },
            },
          },
          {
            id: "f-poplin",
            label: "Poplin",
            icon: "layers",
            action: {
              type: "products",
              label: "Poplin Fabric",
              params: { businessCategory: "Fabrics", category: "Poplin" },
            },
          },
          {
            id: "f-canvas",
            label: "Canvas",
            icon: "grid",
            action: {
              type: "products",
              label: "Canvas Fabric",
              params: { businessCategory: "Fabrics", category: "Canvas" },
            },
          },
          {
            id: "f-muslin",
            label: "Muslin",
            icon: "layers",
            action: {
              type: "products",
              label: "Muslin Fabric",
              params: { businessCategory: "Fabrics", category: "Muslin" },
            },
          },
          {
            id: "f-jersey",
            label: "Jersey",
            icon: "layers",
            action: {
              type: "products",
              label: "Jersey Fabric",
              params: { businessCategory: "Fabrics", category: "Jersey" },
            },
          },
          {
            id: "f-rib-knit",
            label: "Rib Knit",
            icon: "layers",
            action: {
              type: "products",
              label: "Rib Knit Fabric",
              params: { businessCategory: "Fabrics", category: "Rib Knit" },
            },
          },
          {
            id: "f-terry",
            label: "Terry Fabric",
            icon: "layers",
            action: {
              type: "products",
              label: "Terry Fabric Fabric",
              params: { businessCategory: "Fabrics", category: "Terry Fabric" },
            },
          },
          {
            id: "f-nonwoven",
            label: "Non-Woven",
            icon: "layers",
            action: {
              type: "products",
              label: "Non-Woven Fabric",
              params: { businessCategory: "Fabrics", category: "Non-Woven" },
            },
          },
          {
            id: "f-modal",
            label: "Modal",
            icon: "eco",
            action: {
              type: "products",
              label: "Modal Fabric",
              params: { businessCategory: "Fabrics", category: "Modal" },
            },
          },
          {
            id: "f-tencel",
            label: "Tencel / Lyocell",
            icon: "eco",
            action: {
              type: "products",
              label: "Tencel / Lyocell Fabric",
              params: { businessCategory: "Fabrics", category: "Tencel / Lyocell" },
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
    sidebarImage: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486831/stitchgrid/static/frontend/frontend/categories/trims.png",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486900/stitchgrid/static/frontend/frontend/categories/trims/zippers.jpg",
            action: {
              type: "products",
              label: "Zippers",
              params: { businessCategory: "Trims", category: "Zippers" },
            },
          },
          {
            id: "t-buttons",
            label: "Buttons",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486890/stitchgrid/static/frontend/frontend/categories/trims/buttons.jpg",
            action: {
              type: "products",
              label: "Buttons",
              params: { businessCategory: "Trims", category: "Buttons" },
            },
          },
          {
            id: "t-labels",
            label: "Labels",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486876/stitchgrid/static/frontend/frontend/categories/manufacturing/private-label.jpg",
            action: {
              type: "products",
              label: "Labels",
              params: { categorySlug: "labels-and-tags", businessCategory: "Trims", category: "Labels" },
            },
          },
          {
            id: "t-elastic",
            label: "Elastic",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486893/stitchgrid/static/frontend/frontend/categories/trims/elastic.jpg",
            action: {
              type: "products",
              label: "Elastic Bands",
              params: { businessCategory: "Trims", category: "Elastic" },
            },
          },
          {
            id: "t-lace",
            label: "Lace",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486896/stitchgrid/static/frontend/frontend/categories/trims/lace.jpg",
            action: {
              type: "products",
              label: "Lace",
              params: { categorySlug: "laces-and-ribbons", businessCategory: "Trims", category: "Lace" },
            },
          },
          {
            id: "t-ribbons",
            label: "Ribbons",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486899/stitchgrid/static/frontend/frontend/categories/trims/ribbons.jpg",
            action: {
              type: "products",
              label: "Ribbons",
              params: { categorySlug: "laces-and-ribbons", businessCategory: "Trims", category: "Ribbons" },
            },
          },
          {
            id: "t-drawcords",
            label: "Drawcords",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486892/stitchgrid/static/frontend/frontend/categories/trims/drawcords.jpg",
            action: {
              type: "products",
              label: "Drawcords",
              params: { businessCategory: "Trims", category: "Drawcords" },
            },
          },
          {
            id: "t-tapes",
            label: "Tapes",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486899/stitchgrid/static/frontend/frontend/categories/trims/tapes.jpg",
            action: {
              type: "products",
              label: "Tapes",
              params: { businessCategory: "Trims", category: "Tapes" },
            },
          },
        ],
      },
      {
        title: "",
        layout: "grid4",
        items: [
          {
            id: "t-snaps",
            label: "Snaps",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486890/stitchgrid/static/frontend/frontend/categories/trims/buttons.jpg",
            action: {
              type: "products",
              label: "Snaps",
              params: { businessCategory: "Trims", category: "Snaps" },
            },
          },
          {
            id: "t-hooks",
            label: "Hooks",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486895/stitchgrid/static/frontend/frontend/categories/trims/hooks.jpg",
            action: {
              type: "products",
              label: "Hooks",
              params: { businessCategory: "Trims", category: "Hooks" },
            },
          },
          {
            id: "t-eyelets",
            label: "Eyelets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486894/stitchgrid/static/frontend/frontend/categories/trims/eyelets.jpg",
            action: {
              type: "products",
              label: "Eyelets",
              params: { businessCategory: "Trims", category: "Eyelets" },
            },
          },
          {
            id: "t-other",
            label: "Other Trims",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486897/stitchgrid/static/frontend/frontend/categories/trims/other-trims.jpg",
            action: {
              type: "products",
              label: "Other Trims",
              params: { categorySlug: "textile-accessories", businessCategory: "Trims", category: "Other Trims" },
            },
          },
          {
            id: "t-threads",
            label: "Threads",
            icon: "layers",
            action: {
              type: "products",
              label: "Threads",
              params: { businessCategory: "Trims", category: "Threads" },
            },
          },
          {
            id: "t-interlining",
            label: "Interlining & Fusing",
            icon: "layers",
            action: {
              type: "products",
              label: "Interlining & Fusing",
              params: { businessCategory: "Trims", category: "Interlining & Fusing" },
            },
          },
          {
            id: "t-velcro",
            label: "Velcro / Hook & Loop",
            icon: "link",
            action: {
              type: "products",
              label: "Velcro / Hook & Loop",
              params: { businessCategory: "Trims", category: "Velcro / Hook & Loop" },
            },
          },
          {
            id: "t-patches",
            label: "Patches & Badges",
            icon: "verified",
            action: {
              type: "products",
              label: "Patches & Badges",
              params: { businessCategory: "Trims", category: "Patches & Badges" },
            },
          },
          {
            id: "t-buckles",
            label: "Buckles & Fasteners",
            icon: "settings",
            action: {
              type: "products",
              label: "Buckles & Fasteners",
              params: { businessCategory: "Trims", category: "Buckles & Fasteners" },
            },
          },
          {
            id: "t-drawstrings",
            label: "Drawstrings & Cords",
            icon: "cable",
            action: {
              type: "products",
              label: "Drawstrings & Cords",
              params: { businessCategory: "Trims", category: "Drawstrings & Cords" },
            },
          },
          {
            id: "t-piping",
            label: "Piping",
            icon: "minus",
            action: {
              type: "products",
              label: "Piping",
              params: { businessCategory: "Trims", category: "Piping" },
            },
          },
          {
            id: "t-braids",
            label: "Braids",
            icon: "layers",
            action: {
              type: "products",
              label: "Braids",
              params: { businessCategory: "Trims", category: "Braids" },
            },
          },
          {
            id: "t-appliques",
            label: "Appliques",
            icon: "shapes",
            action: {
              type: "products",
              label: "Appliques",
              params: { businessCategory: "Trims", category: "Appliques" },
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
    sidebarImage: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486820/stitchgrid/static/frontend/frontend/categories/sampling.png",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Proto Sample Development" },
          },
          {
            id: "s-fit",
            label: "Fit Sample",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486870/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-tops.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Fit Sample Approval" },
          },
          {
            id: "s-sizeset",
            label: "Size Set",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486889/stitchgrid/static/frontend/frontend/categories/sampling/size-set.jpg",
            action: { type: "rfq", category: "Sampling", productName: "Size Set Sampling" },
          },
          {
            id: "s-wash",
            label: "Wash Sample",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486839/stitchgrid/static/frontend/frontend/categories/fabrics/denim.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "Tops Samples",
              params: { businessCategory: "Sampling", category: "Tops" },
            },
          },
          {
            id: "sc-bottoms",
            label: "Bottoms",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486882/stitchgrid/static/frontend/frontend/categories/mens-wear/trousers.jpg",
            action: {
              type: "products",
              label: "Bottoms Samples",
              params: { businessCategory: "Sampling", category: "Bottoms" },
            },
          },
          {
            id: "sc-dresses",
            label: "Dresses",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486868/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-dresses.jpg",
            action: {
              type: "products",
              label: "Dresses Samples",
              params: { businessCategory: "Sampling", category: "Dresses" },
            },
          },
          {
            id: "sc-outerwear",
            label: "Outerwear",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg",
            action: {
              type: "products",
              label: "Outerwear Samples",
              params: { businessCategory: "Sampling", category: "Outerwear" },
            },
          },
          {
            id: "sc-shirts",
            label: "Shirts",
            icon: "category",
            action: {
              type: "products",
              label: "Shirts Samples",
              params: { businessCategory: "Sampling", category: "Shirts" },
            },
          },
          {
            id: "sc-knitwear",
            label: "Knitwear",
            icon: "category",
            action: {
              type: "products",
              label: "Knitwear Samples",
              params: { businessCategory: "Sampling", category: "Knitwear" },
            },
          },
          {
            id: "sc-denim",
            label: "Denim",
            icon: "category",
            action: {
              type: "products",
              label: "Denim Samples",
              params: { businessCategory: "Sampling", category: "Denim" },
            },
          },
          {
            id: "sc-activewear",
            label: "Activewear",
            icon: "category",
            action: {
              type: "products",
              label: "Activewear Samples",
              params: { businessCategory: "Sampling", category: "Activewear" },
            },
          },
          {
            id: "sc-uniforms",
            label: "Uniforms",
            icon: "category",
            action: {
              type: "products",
              label: "Uniforms Samples",
              params: { businessCategory: "Sampling", category: "Uniforms" },
            },
          },
          {
            id: "sc-fabrics",
            label: "Fabric Samples",
            icon: "category",
            action: {
              type: "products",
              label: "Fabric Samples Samples",
              params: { businessCategory: "Sampling", category: "Fabric Samples" },
            },
          },
          {
            id: "sc-trims",
            label: "Trim Samples",
            icon: "category",
            action: {
              type: "products",
              label: "Trim Samples Samples",
              params: { businessCategory: "Sampling", category: "Trim Samples" },
            },
          },
          {
            id: "sc-accessories",
            label: "Accessories",
            icon: "category",
            action: {
              type: "products",
              label: "Accessories Samples",
              params: { businessCategory: "Sampling", category: "Accessories" },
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486872/stitchgrid/static/frontend/frontend/categories/manufacturing/cutting.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486877/stitchgrid/static/frontend/frontend/categories/manufacturing/stitching.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486875/stitchgrid/static/frontend/frontend/categories/manufacturing/printing.jpg",
            action: {
              type: "products",
              label: "Printing Services",
              params: { categorySlug: "printing", category: "Printing" },
            },
          },
          {
            id: "mfg-embroidery",
            label: "Embroidery",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486873/stitchgrid/static/frontend/frontend/categories/manufacturing/embroidery.jpg",
            action: {
              type: "products",
              label: "Embroidery Services",
              params: { categorySlug: "embroidery", category: "Embroidery" },
            },
          },
          {
            id: "mfg-washing",
            label: "Washing",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486878/stitchgrid/static/frontend/frontend/categories/manufacturing/washing.jpg",
            action: {
              type: "products",
              label: "Washing & Finishing",
              params: { categorySlug: "washing-and-finishing", category: "Washing & Finishing" },
            },
          },
          {
            id: "mfg-finishing",
            label: "Finishing",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Finishing Services",
              params: { categorySlug: "washing-and-finishing", category: "Finishing" },
            },
          },
          {
            id: "mfg-packaging",
            label: "Packaging",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486874/stitchgrid/static/frontend/frontend/categories/manufacturing/packaging.jpg",
            action: {
              type: "products",
              label: "Apparel Packaging",
              params: { categorySlug: "packaging", category: "Packaging" },
            },
          },
          {
            id: "mfg-privatelabel",
            label: "Private Label",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486876/stitchgrid/static/frontend/frontend/categories/manufacturing/private-label.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "Men's T-Shirts",
              params: { businessCategory: "Garments", category: "T-Shirts", gender: "Men" },
            },
          },
          {
            id: "mw-shirts",
            label: "Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Men's Shirts",
              params: { businessCategory: "Garments", category: "Shirts", gender: "Men" },
            },
          },
          {
            id: "mw-polo",
            label: "Polo Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486856/stitchgrid/static/frontend/frontend/categories/garments/polo-tshirts.png",
            action: {
              type: "products",
              label: "Men's Polo Shirts",
              params: { businessCategory: "Garments", category: "Polo Shirts", gender: "Men" },
            },
          },
          {
            id: "mw-hoodies",
            label: "Hoodies",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486881/stitchgrid/static/frontend/frontend/categories/mens-wear/hoodies.jpg",
            action: {
              type: "products",
              label: "Men's Hoodies",
              params: { businessCategory: "Garments", category: "Hoodies", gender: "Men" },
            },
          },
          {
            id: "mw-sweatshirts",
            label: "Sweatshirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486861/stitchgrid/static/frontend/frontend/categories/garments/sweatshirts.jpg",
            action: {
              type: "products",
              label: "Men's Sweatshirts",
              params: { businessCategory: "Garments", category: "Sweatshirts", gender: "Men" },
            },
          },
          {
            id: "mw-jackets",
            label: "Jackets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg",
            action: {
              type: "products",
              label: "Men's Jackets",
              params: { businessCategory: "Garments", category: "Jackets", gender: "Men" },
            },
          },
          {
            id: "mw-jeans",
            label: "Jeans",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Men's Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans", gender: "Men" },
            },
          },
          {
            id: "mw-trousers",
            label: "Trousers",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486882/stitchgrid/static/frontend/frontend/categories/mens-wear/trousers.jpg",
            action: {
              type: "products",
              label: "Men's Trousers",
              params: { businessCategory: "Garments", category: "Trousers", gender: "Men" },
            },
          },
          {
            id: "mw-shorts",
            label: "Shorts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486867/stitchgrid/static/frontend/frontend/categories/kids-wear/boys-sets.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486883/stitchgrid/static/frontend/frontend/categories/mens-wear/winter-wear.jpg",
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
          {
            id: "mw-joggers",
            label: "Joggers",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Joggers",
              params: { businessCategory: "Garments", category: "Joggers", gender: "Men" },
            },
          },
          {
            id: "mw-cargo",
            label: "Cargo Pants",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Cargo Pants",
              params: { businessCategory: "Garments", category: "Cargo Pants", gender: "Men" },
            },
          },
          {
            id: "mw-tracksuits",
            label: "Tracksuits",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Tracksuits",
              params: { businessCategory: "Garments", category: "Tracksuits", gender: "Men" },
            },
          },
          {
            id: "mw-cardigans",
            label: "Cardigans",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Cardigans",
              params: { businessCategory: "Garments", category: "Cardigans", gender: "Men" },
            },
          },
          {
            id: "mw-coats",
            label: "Coats",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Coats",
              params: { businessCategory: "Garments", category: "Coats", gender: "Men" },
            },
          },
          {
            id: "mw-nightwear",
            label: "Nightwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Nightwear",
              params: { businessCategory: "Garments", category: "Nightwear", gender: "Men" },
            },
          },
          {
            id: "mw-vests",
            label: "Vests",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Vests",
              params: { businessCategory: "Garments", category: "Vests", gender: "Men" },
            },
          },
          {
            id: "mw-workwear",
            label: "Workwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Men's Workwear",
              params: { businessCategory: "Garments", category: "Workwear", gender: "Men" },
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486903/stitchgrid/static/frontend/frontend/categories/womens-wear/dresses.jpg",
            action: {
              type: "products",
              label: "Kurtis",
              params: { businessCategory: "Garments", category: "Kurtis", gender: "Women" },
            },
          },
          {
            id: "ww-dresses",
            label: "Dresses",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486903/stitchgrid/static/frontend/frontend/categories/womens-wear/dresses.jpg",
            action: {
              type: "products",
              label: "Dresses",
              params: { businessCategory: "Garments", category: "Dresses", gender: "Women" },
            },
          },
          {
            id: "ww-tops",
            label: "Tops",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486904/stitchgrid/static/frontend/frontend/categories/womens-wear/fusion-wear.jpg",
            action: {
              type: "products",
              label: "Tops",
              params: { businessCategory: "Garments", category: "Tops", gender: "Women" },
            },
          },
          {
            id: "ww-coords",
            label: "Co-ords",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486902/stitchgrid/static/frontend/frontend/categories/womens-wear/co-ords.jpg",
            action: {
              type: "products",
              label: "Co-ords",
              params: { businessCategory: "Garments", category: "Co-ords", gender: "Women" },
            },
          },
          {
            id: "ww-skirts",
            label: "Skirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486908/stitchgrid/static/frontend/frontend/categories/womens-wear/skirts.jpg",
            action: {
              type: "products",
              label: "Skirts",
              params: { businessCategory: "Garments", category: "Skirts", gender: "Women" },
            },
          },
          {
            id: "ww-jeans",
            label: "Jeans",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png",
            action: {
              type: "products",
              label: "Women's Jeans",
              params: { categorySlug: "jeans-and-denim-wear", businessCategory: "Garments", category: "Jeans", gender: "Women" },
            },
          },
          {
            id: "ww-trousers",
            label: "Trousers",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486909/stitchgrid/static/frontend/frontend/categories/womens-wear/trousers.jpg",
            action: {
              type: "products",
              label: "Women's Trousers",
              params: { businessCategory: "Garments", category: "Trousers", gender: "Women" },
            },
          },
          {
            id: "ww-tshirts",
            label: "T-Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486864/stitchgrid/static/frontend/frontend/categories/garments/tshirts-icon.png",
            action: {
              type: "products",
              label: "Women's T-Shirts",
              params: { businessCategory: "Garments", category: "T-Shirts", gender: "Women" },
            },
          },
          {
            id: "ww-shirts",
            label: "Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486858/stitchgrid/static/frontend/frontend/categories/garments/shirt-icon.png",
            action: {
              type: "products",
              label: "Women's Shirts",
              params: { businessCategory: "Garments", category: "Shirts", gender: "Women" },
            },
          },
          {
            id: "ww-hoodies",
            label: "Hoodies",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486851/stitchgrid/static/frontend/frontend/categories/garments/hoodies-icon.png",
            action: {
              type: "products",
              label: "Women's Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies", gender: "Women" },
            },
          },
          {
            id: "ww-jackets",
            label: "Jackets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg",
            action: {
              type: "products",
              label: "Women's Jackets",
              params: { businessCategory: "Garments", category: "Jackets", gender: "Women" },
            },
          },
          {
            id: "ww-ethnic",
            label: "Ethnic Wear",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486880/stitchgrid/static/frontend/frontend/categories/mens-wear/ethnic-wear.jpg",
            action: {
              type: "products",
              label: "Women's Ethnic Wear",
              params: { businessCategory: "Garments", category: "Ethnic Wear", gender: "Women" },
            },
          },
          {
            id: "ww-leggings",
            label: "Leggings",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Leggings",
              params: { businessCategory: "Garments", category: "Leggings", gender: "Women" },
            },
          },
          {
            id: "ww-palazzos",
            label: "Palazzos",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Palazzos",
              params: { businessCategory: "Garments", category: "Palazzos", gender: "Women" },
            },
          },
          {
            id: "ww-shorts",
            label: "Shorts",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Shorts",
              params: { businessCategory: "Garments", category: "Shorts", gender: "Women" },
            },
          },
          {
            id: "ww-jumpsuits",
            label: "Jumpsuits",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Jumpsuits",
              params: { businessCategory: "Garments", category: "Jumpsuits", gender: "Women" },
            },
          },
          {
            id: "ww-gowns",
            label: "Gowns",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Gowns",
              params: { businessCategory: "Garments", category: "Gowns", gender: "Women" },
            },
          },
          {
            id: "ww-sarees",
            label: "Sarees",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Sarees",
              params: { businessCategory: "Garments", category: "Sarees", gender: "Women" },
            },
          },
          {
            id: "ww-lehengas",
            label: "Lehengas",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Lehengas",
              params: { businessCategory: "Garments", category: "Lehengas", gender: "Women" },
            },
          },
          {
            id: "ww-blouses",
            label: "Blouses",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Blouses",
              params: { businessCategory: "Garments", category: "Blouses", gender: "Women" },
            },
          },
          {
            id: "ww-tunics",
            label: "Tunics",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Tunics",
              params: { businessCategory: "Garments", category: "Tunics", gender: "Women" },
            },
          },
          {
            id: "ww-activewear",
            label: "Activewear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Activewear",
              params: { businessCategory: "Garments", category: "Activewear", gender: "Women" },
            },
          },
          {
            id: "ww-nightwear",
            label: "Nightwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Nightwear",
              params: { businessCategory: "Garments", category: "Nightwear", gender: "Women" },
            },
          },
          {
            id: "ww-innerwear",
            label: "Innerwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Innerwear",
              params: { businessCategory: "Garments", category: "Innerwear", gender: "Women" },
            },
          },
          {
            id: "ww-sweaters",
            label: "Sweaters",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Sweaters",
              params: { businessCategory: "Garments", category: "Sweaters", gender: "Women" },
            },
          },
          {
            id: "ww-coats",
            label: "Coats",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Coats",
              params: { businessCategory: "Garments", category: "Coats", gender: "Women" },
            },
          },
          {
            id: "ww-uniforms",
            label: "Uniforms",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Women's Uniforms",
              params: { businessCategory: "Garments", category: "Uniforms", gender: "Women" },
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "Boys T-Shirts",
              params: { businessCategory: "Garments", category: "Boys T-Shirts" },
            },
          },
          {
            id: "kw-bshirts",
            label: "Boys Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg",
            action: {
              type: "products",
              label: "Boys Shirts",
              params: { businessCategory: "Garments", category: "Boys Shirts" },
            },
          },
          {
            id: "kw-bsets",
            label: "Boys Sets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486867/stitchgrid/static/frontend/frontend/categories/kids-wear/boys-sets.jpg",
            action: {
              type: "products",
              label: "Boys Sets",
              params: { businessCategory: "Garments", category: "Boys Sets" },
            },
          },
          {
            id: "kw-gdresses",
            label: "Girls Dresses",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486868/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-dresses.jpg",
            action: {
              type: "products",
              label: "Girls Dresses",
              params: { businessCategory: "Garments", category: "Girls Dresses" },
            },
          },
          {
            id: "kw-gtops",
            label: "Girls Tops",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486870/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-tops.jpg",
            action: {
              type: "products",
              label: "Girls Tops",
              params: { businessCategory: "Garments", category: "Girls Tops" },
            },
          },
          {
            id: "kw-gsets",
            label: "Girls Sets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486869/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-sets.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486851/stitchgrid/static/frontend/frontend/categories/garments/hoodies-icon.png",
            action: {
              type: "products",
              label: "Kids Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies", gender: "Kids" },
            },
          },
          {
            id: "kw-jeans",
            label: "Jeans",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486871/stitchgrid/static/frontend/frontend/categories/kids-wear/winter-wear.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486866/stitchgrid/static/frontend/frontend/categories/kids-wear/age-6-9.jpg",
            action: {
              type: "products",
              label: "6–9 Years Kids",
              params: { categorySlug: "kids-wear", businessCategory: "Garments", category: "Kidswear" },
            },
          },
          {
            id: "kwa-10-14",
            label: "10–14 Years",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486865/stitchgrid/static/frontend/frontend/categories/kids-wear/age-10-14.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg",
            action: {
              type: "products",
              label: "Unisex T-Shirts",
              params: { businessCategory: "Garments", category: "T-Shirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-hoodies",
            label: "Hoodies",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486852/stitchgrid/static/frontend/frontend/categories/garments/hoodies.jpg",
            action: {
              type: "products",
              label: "Unisex Hoodies",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Hoodies", gender: "Unisex" },
            },
          },
          {
            id: "ux-sweatshirts",
            label: "Sweatshirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486861/stitchgrid/static/frontend/frontend/categories/garments/sweatshirts.jpg",
            action: {
              type: "products",
              label: "Unisex Sweatshirts",
              params: { categorySlug: "hoodies-and-sweatshirts", businessCategory: "Garments", category: "Sweatshirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-polo",
            label: "Polo Shirts",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486855/stitchgrid/static/frontend/frontend/categories/garments/polo-shirts.jpg",
            action: {
              type: "products",
              label: "Unisex Polo Shirts",
              params: { businessCategory: "Garments", category: "Polo Shirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-jackets",
            label: "Jackets",
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg",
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
            image: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486860/stitchgrid/static/frontend/frontend/categories/garments/shorts.png",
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
          {
            id: "ux-shirts",
            label: "Shirts",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Shirts",
              params: { businessCategory: "Garments", category: "Shirts", gender: "Unisex" },
            },
          },
          {
            id: "ux-jeans",
            label: "Jeans",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Jeans",
              params: { businessCategory: "Garments", category: "Jeans", gender: "Unisex" },
            },
          },
          {
            id: "ux-trousers",
            label: "Trousers",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Trousers",
              params: { businessCategory: "Garments", category: "Trousers", gender: "Unisex" },
            },
          },
          {
            id: "ux-joggers",
            label: "Joggers",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Joggers",
              params: { businessCategory: "Garments", category: "Joggers", gender: "Unisex" },
            },
          },
          {
            id: "ux-cargo",
            label: "Cargo Pants",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Cargo Pants",
              params: { businessCategory: "Garments", category: "Cargo Pants", gender: "Unisex" },
            },
          },
          {
            id: "ux-tracksuits",
            label: "Tracksuits",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Tracksuits",
              params: { businessCategory: "Garments", category: "Tracksuits", gender: "Unisex" },
            },
          },
          {
            id: "ux-activewear",
            label: "Activewear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Activewear",
              params: { businessCategory: "Garments", category: "Activewear", gender: "Unisex" },
            },
          },
          {
            id: "ux-sweaters",
            label: "Sweaters",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Sweaters",
              params: { businessCategory: "Garments", category: "Sweaters", gender: "Unisex" },
            },
          },
          {
            id: "ux-cardigans",
            label: "Cardigans",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Cardigans",
              params: { businessCategory: "Garments", category: "Cardigans", gender: "Unisex" },
            },
          },
          {
            id: "ux-coats",
            label: "Coats",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Coats",
              params: { businessCategory: "Garments", category: "Coats", gender: "Unisex" },
            },
          },
          {
            id: "ux-nightwear",
            label: "Nightwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Nightwear",
              params: { businessCategory: "Garments", category: "Nightwear", gender: "Unisex" },
            },
          },
          {
            id: "ux-innerwear",
            label: "Innerwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Innerwear",
              params: { businessCategory: "Garments", category: "Innerwear", gender: "Unisex" },
            },
          },
          {
            id: "ux-vests",
            label: "Vests",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Vests",
              params: { businessCategory: "Garments", category: "Vests", gender: "Unisex" },
            },
          },
          {
            id: "ux-workwear",
            label: "Workwear",
            icon: "checkroom",
            action: {
              type: "products",
              label: "Unisex Workwear",
              params: { businessCategory: "Garments", category: "Workwear", gender: "Unisex" },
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
