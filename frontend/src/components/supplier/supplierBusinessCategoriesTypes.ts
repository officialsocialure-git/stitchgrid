import { API_BASE_URL } from "@/constants";

export type BusinessCategoryName = "Garments" | "Fabrics" | "Sampling" | "Trims";

export const BUSINESS_CATEGORY_OPTIONS: {
  name: BusinessCategoryName;
  description: string;
}[] = [
  {
    name: "Garments",
    description: "Manufacturing of finished garments (T-shirts, Shirts, Dresses, etc.)",
  },
  {
    name: "Fabrics",
    description: "Manufacturing or sourcing of fabrics (Cotton, Denim, Polyester, etc.)",
  },
  {
    name: "Sampling",
    description: "Sample development and pattern making (Proto, Fit, Size Set, etc.)",
  },
  {
    name: "Trims",
    description: "Supply of garment accessories (Buttons, Zippers, Labels, Threads, etc.)",
  },
];

/* -------------------------------------------------------------------------- */
/* Product Portfolio Types & Constants                                        */
/* -------------------------------------------------------------------------- */

export type CatalogProduct = {
  id: string;
  name: string;
  itemType: string;
  businessCategory?: string | null;
  imageUrl?: string | null;
  material?: string | null;
  gsm?: number | null;
  images?: { id: string; imageUrl: string; sortOrder: number }[];
  moderationStatus?: string;
  moderationNote?: string | null;
  description?: string | null;
  fabricDetails?: Record<string, any> | null;
  trimDetails?: Record<string, any> | null;
  productDetails?: Record<string, any> | null;
  moq?: number | null;
  unitPrice?: number | string | null;
  maxUnitPrice?: number | string | null;
  currency?: string;
  colors?: string | null;
  sizes?: string | string[] | null;
  priceTiers?: {
    id?: string;
    minQuantity: number;
    maxQuantity?: number | null;
    unitPrice: number | string;
  }[];
  offer?: {
    discountType: "PERCENTAGE" | "FIXED";
    discountValue: number | string;
    startsAt: string;
    endsAt: string;
    minQuantity?: number | null;
    message?: string | null;
    isActive: boolean;
  } | null;
};

export type PriceTierInput = {
  key: string;
  minQuantity: string;
  unitPrice: string;
};

export type CustomAttributeInput = {
  key: string;
  name: string;
  value: string;
};

export type DeliveryTierInput = {
  key: string;
  minQuantity: string;
  leadTimeDays: string;
  negotiable: boolean;
};

export type A1TileInput = {
  key: string;
  image: string | null;
};

export type FabricPriceTier = {
  minQuantity: string;
  unitPrice: string;
  priceUnit: "Meter" | "Kg" | "Yard";
};

export type FabricAttribute = {
  name: string;
  value: string;
};

export type FabricDeliveryTier = {
  minQuantity: string;
  leadTimeDays: string;
  negotiable: boolean;
};

export const A1_MAX_IMAGES = 20;

export function a1PhotoSpec(position: number) {
  return position % 3 === 0
    ? { aspectLabel: "1:1 square", ratio: "1 / 1", size: "1200 × 1200 px", layout: "Full width" }
    : { aspectLabel: "3:2 landscape", ratio: "3 / 2", size: "600 × 400 px", layout: "Half width" };
}

export const GARMENT_SUBCATEGORIES = [
  "T-Shirts",
  "Shirts",
  "Polo T-Shirts",
  "Sweaters & Pullovers",
  "Hoodies",
  "Sweatshirts",
  "Jackets",
  "Jeans",
  "Trousers",
  "Cargo Pants",
  "Shorts",
  "Dresses",
  "Skirts",
  "Ethnic Wear",
  "Tracksuits",
  "Other",
] as const;

export const SAMPLING_SUBCATEGORIES = [
  "Proto Sample",
  "Fit Sample",
  "Size Set Sample",
  "Pre-Production Sample",
  "Production Sample",
  "Counter Sample",
  "Development Sample",
  "Pattern Sample",
  "Other",
] as const;

export const TRIMS_SUBCATEGORIES = [
  "Buttons",
  "Zippers",
  "Labels & Tags",
  "Elastic Bands",
  "Laces & Ribbons",
  "Drawstrings & Cords",
  "Buckles & Fasteners",
  "Hooks & Eyelets",
  "Patches & Badges",
  "Interlining & Fusing",
  "Velcro / Hook & Loop",
  "Other",
] as const;

export const FABRIC_SUBCATEGORIES = [
  "Cotton",
  "Polyester",
  "Linen",
  "Denim",
  "Rayon / Viscose",
  "Silk",
  "Wool",
  "Blended Fabric",
  "Knitted Fabric",
  "Woven Fabric",
  "Non-woven Fabric",
  "Fleece",
  "Terry",
  "Rib",
  "Nylon",
  "Spandex / Elastane",
  "Other",
] as const;

export const FABRIC_COLORS = [
  { name: "Black", hex: "#171717" },
  { name: "White", hex: "#FFFFFF" },
  { name: "Red", hex: "#E53935" },
  { name: "Blue", hex: "#2563EB" },
  { name: "Navy", hex: "#172554" },
  { name: "Green", hex: "#16A34A" },
  { name: "Yellow", hex: "#FACC15" },
  { name: "Pink", hex: "#EC4899" },
  { name: "Purple", hex: "#9333EA" },
  { name: "Orange", hex: "#F97316" },
  { name: "Brown", hex: "#8B5E3C" },
  { name: "Grey", hex: "#9CA3AF" },
  { name: "Beige", hex: "#D6C2A1" },
  { name: "Maroon", hex: "#7F1D1D" },
  { name: "Cream", hex: "#FFF1D6" },
  { name: "Teal", hex: "#0D9488" },
] as const;

export const STANDARD_GARMENT_SIZES = ["S", "M", "L", "XL", "2XL", "3XL", "4XL"] as const;
export const TRIM_PRICE_UNITS = ["Piece", "Meter", "Set", "Roll", "Pair"] as const;

/* -------------------------------------------------------------------------- */
/* Manufacturing Capabilities Types & Constants                               */
/* -------------------------------------------------------------------------- */

export type WorkforceAvailability = "IN_HOUSE" | "OUTSOURCED" | "NOT_AVAILABLE";

export type GarmentWorkforceResource = {
  resource: string;
  availability: WorkforceAvailability;
  headcount: number | null;
};

export type CapabilityMachineItem = {
  equipment: string;
  available: boolean;
  quantity: number | null;
};

export type CapabilityTeamItem = {
  role: string;
  availability: WorkforceAvailability;
  headcount: number | null;
};

export type FabricCapabilityData = {
  expertise: string[];
  processes: string[];
  production: {
    dailyCapacity: number | null;
    monthlyCapacity: number | null;
    capacityUnit: "METERS" | "KG";
    minimumOrderQuantity: number | null;
    maximumOrderQuantity: number | null;
    productionLeadTimeDays: number | null;
    sampleDevelopmentDays: number | null;
  };
  machinery: CapabilityMachineItem[];
  quality: string[];
  certifications: string[];
  customization: string[];
  workforce: CapabilityTeamItem[];
  factory: {
    areaSqFt: number | null;
    productionLines: number | null;
    employees: number | null;
    experienceYears: number | null;
  };
};

export type TrimsCapabilityData = {
  expertise: string[];
  processes: string[];
  production: {
    dailyCapacity: number | null;
    monthlyCapacity: number | null;
    capacityUnit: "PCS" | "SETS" | "METERS";
    minimumOrderQuantity: number | null;
    maximumOrderQuantity: number | null;
    productionLeadTimeDays: number | null;
    sampleDevelopmentDays: number | null;
  };
  machinery: CapabilityMachineItem[];
  quality: string[];
  certifications: string[];
  customization: string[];
  workforce: CapabilityTeamItem[];
  factory: {
    areaSqFt: number | null;
    productionLines: number | null;
    employees: number | null;
    experienceYears: number | null;
  };
};

export const GARMENT_CAP_PRODUCT_CATEGORIES = [
  "T-Shirts",
  "Polo T-Shirts",
  "Shirts",
  "Hoodies & Sweatshirts",
  "Jackets",
  "Jeans & Denim Wear",
  "Bottom Wear",
  "Trousers & Pants",
  "Shorts",
  "Activewear",
  "Activewear & Sportswear",
  "Kids Wear",
  "Workwear",
  "Workwear & Uniforms",
  "Dresses",
  "Dresses & Skirts",
  "Ethnic Wear",
  "Suits",
  "Others",
] as const;

export const GARMENT_CAP_FABRICS = [
  "Cotton",
  "Polyester",
  "Denim",
  "Linen",
  "Blends",
  "Rayon / Viscose",
  "Fleece",
  "Terry",
  "Rib",
  "Nylon",
  "Spandex / Elastane",
  "Others",
] as const;

export const GARMENT_CAP_SERVICES = [
  "Fabric Sourcing",
  "Pattern Making",
  "Sampling",
  "Cutting",
  "Stitching",
  "Printing",
  "Embroidery",
  "Washing",
  "Finishing",
  "Ironing & Pressing",
  "Packaging",
  "Labeling & Tagging",
  "Quality Control (QC)",
] as const;

export const GARMENT_CAP_WORKFORCE_ROLES = [
  "Cutting Masters",
  "Pattern Masters",
  "Sampling Team",
  "Stitching Operators",
  "Embroidery Team",
  "Printing Team",
  "Washing & Finishing Team",
  "Quality Inspectors",
  "Packing Team",
  "Production Supervisors",
] as const;

export const GARMENT_CAP_MACHINERY = [
  "Cutting Machines",
  "Sewing Machines",
  "Overlock Machines",
  "Flatlock Machines",
  "Embroidery Machines",
  "Printing Machines",
  "Fabric Inspection Machines",
  "Finishing Equipment",
] as const;

export const WORKFORCE_STATUS_OPTIONS: { value: WorkforceAvailability; label: string }[] = [
  { value: "IN_HOUSE", label: "In-house" },
  { value: "OUTSOURCED", label: "Outsourced" },
  { value: "NOT_AVAILABLE", label: "Not available" },
];

export const FABRIC_CAP_EXPERTISE = [
  "Cotton Fabric",
  "Polyester Fabric",
  "Linen Fabric",
  "Denim Fabric",
  "Rayon / Viscose",
  "Silk Fabric",
  "Wool Fabric",
  "Blended Fabric",
  "Knitted Fabric",
  "Woven Fabric",
  "Non-woven Fabric",
  "Fleece Fabric",
  "Terry Fabric",
  "Rib Fabric",
  "Nylon Fabric",
  "Spandex / Elastane",
] as const;

export const FABRIC_CAP_PROCESSES = [
  "Knitting",
  "Weaving",
  "Dyeing",
  "Printing",
  "Digital Printing",
  "Screen Printing",
  "Yarn Dyeing",
  "Fabric Finishing",
  "Washing",
  "Brushing",
  "Compacting",
  "Heat Setting",
  "Embroidery",
  "Fabric Coating",
  "Lamination",
  "Fabric Processing",
] as const;

export const FABRIC_CAP_MACHINES = [
  "Circular Knitting Machines",
  "Flat Knitting Machines",
  "Power Loom Machines",
  "Air Jet Loom Machines",
  "Rapier Loom Machines",
  "Dyeing Machines",
  "Printing Machines",
  "Fabric Finishing Machines",
  "Fabric Inspection Machines",
  "Stenter Machines",
  "Compacting Machines",
  "Washing Machines",
  "Embroidery Machines",
  "Heat Setting Machines",
] as const;

export const FABRIC_CAP_QUALITY = [
  "GSM Testing",
  "Colour Fastness Testing",
  "Shrinkage Testing",
  "Fabric Strength Testing",
  "Pilling Resistance Testing",
  "Fabric Inspection",
  "In-house Quality Control",
  "Third-party Quality Testing",
] as const;

export const FABRIC_CAP_CERTS = ["OEKO-TEX", "GOTS", "ISO 9001", "OEKO-TEX STeP"] as const;

export const FABRIC_CAP_CUSTOM = [
  "Custom GSM",
  "Custom Width",
  "Custom Composition",
  "Custom Colours",
  "Custom Prints & Patterns",
  "Custom Finishes",
  "Private Label / Branding",
  "Sustainable / Recycled Fabric Options",
] as const;

export const FABRIC_CAP_ROLES = [
  "Knitting Operators",
  "Weaving Operators",
  "Dyeing & Printing Team",
  "Fabric Finishing Team",
  "Washing & Processing Team",
  "Fabric Inspection Team",
  "Quality Inspectors",
  "Production Supervisors",
] as const;

export const TRIMS_CAP_EXPERTISE = [
  "Buttons",
  "Zippers",
  "Labels & Tags",
  "Elastic Bands",
  "Laces & Ribbons",
  "Drawstrings & Cords",
  "Buckles & Fasteners",
  "Hooks & Eyelets",
  "Patches & Badges",
  "Interlining & Fusing",
  "Velcro / Hook & Loop",
  "Other Trims",
] as const;

export const TRIMS_CAP_PROCESSES = [
  "Injection Moulding",
  "Button Manufacturing",
  "Zipper Assembly",
  "Label Weaving",
  "Elastic Weaving",
  "Ribbon & Lace Weaving",
  "Dyeing",
  "Digital Printing",
  "Screen Printing",
  "Embroidery",
  "Laser Cutting",
  "Die Cutting",
  "Stamping",
  "Plating & Coating",
  "Sewing & Stitching",
  "Heat Transfer",
  "Finishing & Polishing",
  "Quality Inspection",
  "Packaging",
] as const;

export const TRIMS_CAP_MACHINES = [
  "Injection Moulding Machines",
  "Button Making Machines",
  "Zipper Manufacturing Machines",
  "Label Weaving Machines",
  "Jacquard Looms",
  "Elastic Weaving Machines",
  "Ribbon & Lace Weaving Machines",
  "Embroidery Machines",
  "Digital Printing Machines",
  "Screen Printing Machines",
  "Laser Cutting Machines",
  "Die Cutting Machines",
  "Metal Stamping Machines",
  "Plating & Coating Equipment",
  "Heat Transfer Machines",
  "Finishing & Polishing Machines",
  "Quality Inspection Equipment",
  "Packaging Machines",
] as const;

export const TRIMS_CAP_QUALITY = [
  "Colour Fastness Testing",
  "Tensile / Pull Strength Testing",
  "Abrasion & Durability Testing",
  "Dimensional Accuracy Testing",
  "Wash Resistance Testing",
  "Metal Corrosion Testing",
  "Sharp Edge & Safety Inspection",
  "In-house Quality Control",
  "Third-party Quality Testing",
] as const;

export const TRIMS_CAP_CERTS = [
  "OEKO-TEX",
  "GRS (Global Recycled Standard)",
  "ISO 9001",
  "ISO 14001",
  "REACH Compliance",
  "BSCI",
  "SEDEX",
] as const;

export const TRIMS_CAP_CUSTOM = [
  "Custom Colours",
  "Custom Sizes & Dimensions",
  "Custom Shapes & Designs",
  "Logo / Branding",
  "Custom Printing",
  "Embossing / Debossing",
  "Custom Materials",
  "Private Label / OEM",
  "Recycled / Sustainable Materials",
] as const;

export const TRIMS_CAP_ROLES = [
  "Moulding Operators",
  "Weaving Operators",
  "Dyeing & Printing Team",
  "Embroidery Team",
  "Cutting & Stamping Operators",
  "Assembly & Stitching Team",
  "Finishing & Polishing Team",
  "Quality Inspectors",
  "Packaging Team",
  "Production Supervisors",
] as const;

/* -------------------------------------------------------------------------- */
/* Shared Helpers                                                             */
/* -------------------------------------------------------------------------- */

export function resolveCatalogMediaUrl(value?: string | null): string {
  if (!value) return "";
  if (/^(https?:|data:|blob:)/i.test(value)) return value;
  const origin = API_BASE_URL.replace(/\/api\/?$/, "");
  return `${origin}${value.startsWith("/") ? "" : "/"}${value}`;
}

export function localDateInput(value?: string): string {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export function fileToDataUrl(file: File, maxBytes = 10 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`"${file.name}" exceeds the 10 MB upload limit.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

export function createEmptyFabricCapabilities(): FabricCapabilityData {
  return {
    expertise: [],
    processes: [],
    production: {
      dailyCapacity: null,
      monthlyCapacity: null,
      capacityUnit: "METERS",
      minimumOrderQuantity: null,
      maximumOrderQuantity: null,
      productionLeadTimeDays: null,
      sampleDevelopmentDays: null,
    },
    machinery: FABRIC_CAP_MACHINES.map((equipment) => ({
      equipment,
      available: false,
      quantity: null,
    })),
    quality: [],
    certifications: [],
    customization: [],
    workforce: FABRIC_CAP_ROLES.map((role) => ({
      role,
      availability: "NOT_AVAILABLE",
      headcount: null,
    })),
    factory: {
      areaSqFt: null,
      productionLines: null,
      employees: null,
      experienceYears: null,
    },
  };
}

export function createEmptyTrimsCapabilities(): TrimsCapabilityData {
  return {
    expertise: [],
    processes: [],
    production: {
      dailyCapacity: null,
      monthlyCapacity: null,
      capacityUnit: "PCS",
      minimumOrderQuantity: null,
      maximumOrderQuantity: null,
      productionLeadTimeDays: null,
      sampleDevelopmentDays: null,
    },
    machinery: TRIMS_CAP_MACHINES.map((equipment) => ({
      equipment,
      available: false,
      quantity: null,
    })),
    quality: [],
    certifications: [],
    customization: [],
    workforce: TRIMS_CAP_ROLES.map((role) => ({
      role,
      availability: "NOT_AVAILABLE",
      headcount: null,
    })),
    factory: {
      areaSqFt: null,
      productionLines: null,
      employees: null,
      experienceYears: null,
    },
  };
}
