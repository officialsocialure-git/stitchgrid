import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AppError, sendOk } from "../utils/http";
import { audit } from "../services/audit";
import { invalidateCachePattern } from "../services/cache";
import { queueCatalogItemIndex, removeCatalogItemFromIndex, searchCatalogIds, suggestCatalogTerms } from "../services/elasticsearch";
import { ensureMarketplaceCategoriesSeeded } from "../services/marketplace-categories";

const priceTierSchema = z.object({
  minQuantity: z.coerce.number().int().positive(),
  maxQuantity: z.coerce.number().int().positive().nullable().optional(),
  unitPrice: z.coerce.number().positive(),
});
const customAttributesSchema = z.array(z.object({
  name: z.string().trim().min(1).max(80),
  value: z.string().trim().min(1).max(250),
})).max(30).superRefine((attributes, context) => {
  const names = attributes.map(attribute => attribute.name.toLocaleLowerCase());
  if (new Set(names).size !== names.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: "Custom attribute names must be unique.", path: [] });
  }
});
const deliveryTermsSchema = z.object({
  destination: z.string().trim().min(2).max(3),
  tiers: z.array(z.object({
    minQuantity: z.coerce.number().int().positive(),
    leadTimeDays: z.coerce.number().int().positive().optional(),
    negotiable: z.boolean().optional(),
  }).refine(tier => Boolean(tier.negotiable) || tier.leadTimeDays !== undefined, { message: "Enter lead time days or mark the tier as negotiable." })).max(4),
  shippingNote: z.string().max(500).optional(),
}).superRefine((delivery, context) => {
  delivery.tiers.forEach((tier, index) => {
    if (index > 0 && tier.minQuantity <= delivery.tiers[index - 1].minQuantity) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Each delivery tier must have a higher minimum quantity than the previous tier.", path: ["tiers", index, "minQuantity"] });
    }
  });
});
const a1ContentSchema = z.object({
  // title/subtitle and tile copy remain optional for compatibility with older product records.
  title: z.string().trim().min(2).max(100).optional(),
  subtitle: z.string().trim().max(240).optional(),
  heroImageUrl: z.string().url().max(2000),
  // Ordered image-only gallery: the client renders 1 full, 2 half, then repeats.
  tiles: z.array(z.object({
    key: z.string().trim().min(1).max(80),
    title: z.string().trim().min(2).max(60).optional(),
    description: z.string().trim().min(2).max(120).optional(),
    imageUrl: z.string().url().max(2000),
  })).max(19),
}).nullable();

const productDetailsSchema = z.record(z.string(), z.unknown()).superRefine((details, context) => {
  if (details.customAttributes !== undefined) {
    const parsed = customAttributesSchema.safeParse(details.customAttributes);
    if (!parsed.success) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.error.issues.map(issue => issue.message).join("; "),
        path: ["customAttributes"],
      });
    }
  }
  if (details.deliveryTerms !== undefined) {
    const parsed = deliveryTermsSchema.safeParse(details.deliveryTerms);
    if (!parsed.success) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.error.issues.map(issue => issue.message).join("; "),
        path: ["deliveryTerms"],
      });
    }
  }
  if (details.a1Content !== undefined) {
    const parsed = a1ContentSchema.safeParse(details.a1Content);
    if (!parsed.success) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: parsed.error.issues.map(issue => issue.message).join("; "),
        path: ["a1Content"],
      });
    }
  }
});

const productOfferSchema = z.object({
  discountType: z.enum(["PERCENTAGE", "FIXED"]).default("PERCENTAGE"),
  discountValue: z.coerce.number().positive(),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  minQuantity: z.coerce.number().int().positive().optional(),
  message: z.string().trim().max(180).optional(),
  isActive: z.boolean().default(true),
}).superRefine((offer, context) => {
  if (offer.endsAt <= offer.startsAt) context.addIssue({ code: z.ZodIssueCode.custom, message: "Offer end date must be after the start date.", path: ["endsAt"] });
  if (offer.discountType === "PERCENTAGE" && offer.discountValue >= 100) context.addIssue({ code: z.ZodIssueCode.custom, message: "Percentage discount must be less than 100%.", path: ["discountValue"] });
});

function assertOfferDiscountIsValid(
  offer: z.infer<typeof productOfferSchema> | null | undefined,
  tiers: { minQuantity: number; unitPrice: unknown }[],
  fallbackPrice?: unknown
) {
  if (!offer || offer.discountType !== "FIXED") return;
  const applicableTiers = tiers.filter(tier => !offer.minQuantity || tier.minQuantity >= offer.minQuantity);
  if (offer.minQuantity) {
    const sourceTier = [...tiers].reverse().find(tier => tier.minQuantity <= offer.minQuantity!);
    if (sourceTier && !applicableTiers.some(tier => tier.minQuantity === sourceTier.minQuantity)) applicableTiers.unshift(sourceTier);
  }
  const prices = applicableTiers.length
    ? applicableTiers.map(tier => Number(tier.unitPrice))
    : fallbackPrice != null ? [Number(fallbackPrice)] : [];
  if (prices.some(price => !Number.isFinite(price) || offer.discountValue >= price)) {
    throw new AppError(400, "Fixed discount must be lower than every applicable unit price.");
  }
}

const priceTiersSchema = z.array(priceTierSchema).max(5).superRefine((tiers, context) => {
  tiers.forEach((tier, index) => {
    if (index > 0 && tier.minQuantity <= tiers[index - 1].minQuantity) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: "Each price tier must have a higher minimum quantity than the previous tier.", path: [index, "minQuantity"] });
    }
  });
});

const fabricDetailsSchema = z.object({
  composition: z.string().max(240).optional(),
  construction: z.union([z.enum(["Knitted", "Woven", "Non-woven"]), z.literal("")]).optional(),
  gsm: z.number().int().positive().max(2000).nullable().optional(),
  width: z.string().max(80).optional(),
  yarnCount: z.string().max(80).optional(),
  weaveKnitType: z.string().max(120).optional(),
  stretchability: z.enum(["Non-stretch", "2-way stretch", "4-way stretch"]).optional(),
  finish: z.string().max(120).optional(),
  pattern: z.string().max(120).optional(),
  priceUnit: z.enum(["Meter", "Kg", "Yard"]).optional(),
  bulkPricing: z.array(z.object({
    minQuantity: z.coerce.number().int().positive(),
    unitPrice: z.coerce.number().positive(),
    priceUnit: z.enum(["Meter", "Kg", "Yard"]).optional(),
  })).max(5).superRefine((tiers, context) => {
    tiers.forEach((tier, index) => {
      if (index > 0 && tier.minQuantity <= tiers[index - 1].minQuantity) {
        context.addIssue({ code: z.ZodIssueCode.custom, message: "Each fabric bulk tier must have a higher minimum quantity than the previous tier.", path: [index, "minQuantity"] });
      }
    });
  }).optional(),
  sampleAvailable: z.boolean().optional(),
  samplePrice: z.number().positive().nullable().optional(),
  leadTime: z.string().max(80).optional(),
  stockType: z.enum(["READY_STOCK", "MADE_TO_ORDER"]).optional(),
  availableQuantity: z.number().positive().nullable().optional(),
  colours: z.array(z.string().trim().min(1).max(50)).max(40).optional(),
  customization: z.boolean().optional(),
  customDyeing: z.boolean().optional(),
  customPrinting: z.boolean().optional(),
  privateLabel: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
}).passthrough();

const trimDetailsSchema = z.object({
  material: z.string().max(120).optional(),
  size: z.string().max(100).optional(),
  width: z.string().max(80).optional(),
  thickness: z.string().max(80).optional(),
  finish: z.string().max(120).optional(),
  shape: z.string().max(120).optional(),
  priceUnit: z.enum(["Piece", "Meter", "Set", "Roll", "Pair"]).optional(),
  colors: z.array(z.string().trim().min(1).max(50)).max(40).optional(),
  stockType: z.enum(["READY_STOCK", "MADE_TO_ORDER"]).optional(),
  availableQuantity: z.number().positive().nullable().optional(),
  sampleAvailable: z.boolean().optional(),
  samplePrice: z.number().positive().nullable().optional(),
  leadTime: z.string().max(80).optional(),
  packaging: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
  customColours: z.boolean().optional(),
  customSize: z.boolean().optional(),
  customLogo: z.boolean().optional(),
  printing: z.boolean().optional(),
  privateLabel: z.boolean().optional(),
}).passthrough();

const productFields = {
  name: z.string().trim().min(2).max(180),
  itemType: z.string().trim().min(2).max(100),
  businessCategory: z.enum(["Garments", "Fabrics", "Sampling", "Trims"]).optional(),
  description: z.string().max(4000).optional(),
  moq: z.coerce.number().int().positive().optional(),
  unitPrice: z.coerce.number().positive().optional(),
  maxUnitPrice: z.coerce.number().positive().optional(),
  currency: z.string().length(3).default("INR"),
  imageUrl: z.string().url().max(2000).optional(),
  additionalImageUrls: z.array(z.string().url().max(2000)).max(8).optional().default([]),
  gender: z.string().max(30).optional(),
  material: z.string().max(120).optional(),
  gsm: z.coerce.number().int().positive().max(2000).optional(),
  sizes: z.array(z.string().trim().min(1).max(30)).max(30).optional().default([]),
  colors: z.array(z.string().trim().min(1).max(50)).max(40).optional().default([]),
  manufacturingType: z.string().max(80).optional(),
  customization: z.boolean().optional().default(false),
  priceTiers: priceTiersSchema.optional().default([]),
  fabricDetails: fabricDetailsSchema.optional(),
  trimDetails: trimDetailsSchema.optional(),
  productDetails: productDetailsSchema.optional(),
  offer: productOfferSchema.nullable().optional(),
};

const normalizeCatalogLabel = (value: string | null | undefined) =>
  (value || "").toLocaleLowerCase().replace(/[^a-z0-9]/g, "");

const catalogBusinessCategoryAliases: Record<string, string> = {
  garments: "Garments", garment: "Garments", apparel: "Garments", apparels: "Garments",
  fabrics: "Fabrics", fabric: "Fabrics", textile: "Fabrics", textiles: "Fabrics",
  trims: "Trims", trim: "Trims", accessories: "Trims", accessory: "Trims",
  sampling: "Sampling", sample: "Sampling", samples: "Sampling"
};

const legacyCatalogItemTypes: Record<string, string[]> = {
  Garments: [
    "tshirts", "tshirt", "shirts", "shirt", "polotshirts", "poloshirts",
    "sweaterspullovers", "sweaters", "pullovers", "hoodies", "sweatshirts",
    "jackets", "jeans", "trousers", "cargopants", "shorts", "dresses",
    "skirts", "ethnicwear", "tracksuits"
  ],
  Fabrics: [
    "cotton", "polyester", "linen", "denim", "rayonviscose", "rayon",
    "viscose", "silk", "wool", "blendedfabric", "blendedfabrics",
    "knittedfabric", "knitted", "knit", "wovenfabric", "woven",
    "nonwovenfabric", "nonwoven", "fleece", "terry", "rib", "nylon",
    "spandelastane", "spandex", "elastane"
  ],
  Trims: [
    "buttons", "button", "zippers", "zipper", "zip", "threads", "thread",
    "sewingthreads", "labelsandtags", "labels", "tags", "elasticbands",
    "elastic", "lacesandribbons", "laces", "ribbons", "drawstringsandcords",
    "drawstrings", "cords", "bucklesandfasteners", "buckles", "fasteners",
    "hooksandeyelets", "hooks", "eyelets", "patchesandbadges", "patches",
    "badges", "interliningandfusing", "interlining", "fusing",
    "velcrohookloop", "velcro", "hookandloop"
  ],
  Sampling: [
    "protosample", "fitsample", "sizesetsample", "preproductionsample",
    "productionsample", "countersample", "developmentsample", "patternsample"
  ]
};

function resolveCatalogBusinessCategory(item: {
  businessCategory: string | null;
  itemType: string;
  fabricDetails: unknown;
  trimDetails: unknown;
}) {
  const explicitCategory = catalogBusinessCategoryAliases[normalizeCatalogLabel(item.businessCategory)];
  if (explicitCategory) return explicitCategory;

  // Some older records used "Other" as itemType but retained category-specific details.
  if (item.fabricDetails) return "Fabrics";
  if (item.trimDetails) return "Trims";

  const normalizedItemType = normalizeCatalogLabel(item.itemType);
  return (Object.entries(legacyCatalogItemTypes) as [string, string[]][])
    .find(([, itemTypes]) => itemTypes.includes(normalizedItemType))?.[0] || null;
}

export async function listMyCatalogItems(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = String(req.query.organizationId || "");
    if (!organizationId) throw new AppError(400, "Organization ID is required");
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId, role: "SUPPLIER", isActive: true },
      select: { id: true }
    });
    if (!membership) throw new AppError(403, "Active supplier membership required");
    const profile = await prisma.supplierProfile.findUnique({ where: { organizationId }, select: { id: true } });
    if (!profile) return sendOk(res, []);
    const requestedCategory = String(req.query.businessCategory || "");
    const items = await prisma.catalogItem.findMany({
      where: { supplierProfileId: profile.id },
      include: { images: { orderBy: { sortOrder: "asc" } }, priceTiers: { orderBy: { minQuantity: "asc" } }, offer: true },
      orderBy: { createdAt: "desc" }
    });

    // Older listings may have a null or differently-cased businessCategory.
    // Resolve their category from the historical itemType without changing stored data.
    const filteredItems = requestedCategory
      ? items.filter(item => resolveCatalogBusinessCategory(item) ===
          (catalogBusinessCategoryAliases[normalizeCatalogLabel(requestedCategory)] || requestedCategory))
      : items;

    return sendOk(res, filteredItems);
  } catch (error) { next(error); }
}

export async function createCatalogItem(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ organizationId: z.string().min(1), ...productFields }).refine(value => value.maxUnitPrice === undefined || value.unitPrice === undefined || value.maxUnitPrice >= value.unitPrice, { message: "Maximum price must be greater than or equal to minimum price", path: ["maxUnitPrice"] }).parse(req.body);
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: input.organizationId, role: "SUPPLIER", isActive: true },
      select: { id: true }
    });
    if (!membership) throw new AppError(403, "Active supplier membership required");
    assertOfferDiscountIsValid(input.offer, input.priceTiers, input.unitPrice);

    const created = await prisma.$transaction(async (tx) => {
      const profile = await tx.supplierProfile.upsert({
        where: { organizationId: input.organizationId }, create: { organizationId: input.organizationId }, update: {}
      });
      if (input.businessCategory) {
        const selectedBusinessCategory = await tx.supplierBusinessCategory.findUnique({
          where: { supplierProfileId_category: { supplierProfileId: profile.id, category: input.businessCategory } },
          select: { id: true }
        });
        if (!selectedBusinessCategory) throw new AppError(400, "Select this business category in your supplier profile before adding products.");
      }
      await tx.supplierCategory.upsert({
        where: { supplierProfileId_category: { supplierProfileId: profile.id, category: input.itemType } },
        create: { supplierProfileId: profile.id, category: input.itemType }, update: {}
      });
      const trimCustom = Boolean(input.trimDetails?.customColours || input.trimDetails?.customSize || input.trimDetails?.customLogo || input.trimDetails?.printing || input.trimDetails?.privateLabel);
      const fabricCustom = Boolean(input.fabricDetails?.customization || input.fabricDetails?.customDyeing || input.fabricDetails?.customPrinting || input.fabricDetails?.privateLabel);
      return tx.catalogItem.create({
        data: {
          supplierProfileId: profile.id, name: input.name, itemType: input.itemType,
          businessCategory: input.businessCategory ?? null,
          description: input.description, moq: input.moq, unitPrice: input.unitPrice, maxUnitPrice: input.maxUnitPrice,
          currency: input.currency, imageUrl: input.imageUrl, gender: input.gender,
          material: input.material, gsm: input.gsm, sizes: input.sizes.join(","),
          colors: input.colors.join(","), manufacturingType: input.manufacturingType,
          customization: Boolean(input.customization || fabricCustom || trimCustom), fabricDetails: input.fabricDetails as any, trimDetails: input.trimDetails as any, productDetails: input.productDetails as any, moderationStatus: "APPROVED", isActive: true,
          images: input.additionalImageUrls.length ? { create: input.additionalImageUrls.map((imageUrl, index) => ({ imageUrl, sortOrder: index + 1 })) } : undefined,
          priceTiers: input.priceTiers.length ? { create: input.priceTiers.map(tier => ({ minQuantity: tier.minQuantity, maxQuantity: tier.maxQuantity ?? null, unitPrice: tier.unitPrice })) } : undefined,
          offer: input.offer ? { create: { discountType: input.offer.discountType, discountValue: input.offer.discountValue, startsAt: input.offer.startsAt, endsAt: input.offer.endsAt, minQuantity: input.offer.minQuantity ?? null, message: input.offer.message || null, isActive: input.offer.isActive } } : undefined
        },
        include: { images: { orderBy: { sortOrder: "asc" } }, priceTiers: { orderBy: { minQuantity: "asc" } }, offer: true }
      });
    });
    await audit("CATALOG_ITEM_SUBMITTED", "CatalogItem", created.id, req.auth!.userId, input.organizationId);
    queueCatalogItemIndex(created.id);
    await invalidateCachePattern("cache:suppliers:");
    return sendOk(res, created, 201);
  } catch (error) { next(error); }
}

export async function updateCatalogItem(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      name: productFields.name.optional(), itemType: productFields.itemType.optional(),
      businessCategory: z.enum(["Garments", "Fabrics", "Sampling", "Trims"]).nullable().optional(),
      description: z.string().max(4000).nullable().optional(),
      moq: z.coerce.number().int().positive().nullable().optional(),
      unitPrice: z.coerce.number().positive().nullable().optional(),
      maxUnitPrice: z.coerce.number().positive().nullable().optional(),
      currency: z.string().length(3).optional(), imageUrl: z.string().url().max(2000).nullable().optional(),
      gender: z.string().max(30).nullable().optional(), material: z.string().max(120).nullable().optional(),
      gsm: z.coerce.number().int().positive().max(2000).nullable().optional(),
      sizes: z.array(z.string().trim().min(1).max(30)).max(30).optional(),
      colors: z.array(z.string().trim().min(1).max(50)).max(40).optional(),
      manufacturingType: z.string().max(80).nullable().optional(), customization: z.boolean().optional(),
      additionalImageUrls: z.array(z.string().url().max(2000)).max(8).optional(),
      priceTiers: priceTiersSchema.optional(),
      fabricDetails: fabricDetailsSchema.nullable().optional(),
      trimDetails: trimDetailsSchema.nullable().optional(),
      productDetails: productDetailsSchema.nullable().optional(),
      offer: productOfferSchema.nullable().optional(),
    }).refine(value => Object.keys(value).length > 0, "At least one field is required").refine(value => value.maxUnitPrice == null || value.unitPrice == null || value.maxUnitPrice >= value.unitPrice, { message: "Maximum price must be greater than or equal to minimum price", path: ["maxUnitPrice"] }).parse(req.body);
    const item = await prisma.catalogItem.findUnique({ where: { id: String(req.params.itemId) }, include: { supplierProfile: true, priceTiers: { orderBy: { minQuantity: "asc" } } } });
    if (!item) throw new AppError(404, "Product not found");
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: item.supplierProfile.organizationId, role: "SUPPLIER", isActive: true },
      select: { id: true }
    });
    if (!membership) throw new AppError(403, "Active supplier membership required");
    if (input.businessCategory) {
      const selectedBusinessCategory = await prisma.supplierBusinessCategory.findUnique({
        where: { supplierProfileId_category: { supplierProfileId: item.supplierProfileId, category: input.businessCategory } },
        select: { id: true }
      });
      if (!selectedBusinessCategory) throw new AppError(400, "Select this business category in your supplier profile before assigning products.");
    }

    const { additionalImageUrls, priceTiers, sizes, colors, fabricDetails, trimDetails, productDetails, offer, ...fields } = input;
    if (offer !== undefined && offer !== null) assertOfferDiscountIsValid(offer, priceTiers ?? item.priceTiers, item.unitPrice);
    const trimCustom = Boolean(trimDetails && (trimDetails.customColours || trimDetails.customSize || trimDetails.customLogo || trimDetails.printing || trimDetails.privateLabel));
    const fabricCustom = Boolean(fabricDetails && (fabricDetails.customization || fabricDetails.customDyeing || fabricDetails.customPrinting || fabricDetails.privateLabel));
    const hasCustomUpdate = input.customization !== undefined || trimDetails !== undefined || fabricDetails !== undefined;
    const updated = await prisma.$transaction(async tx => {
      if (additionalImageUrls !== undefined) await tx.catalogItemImage.deleteMany({ where: { catalogItemId: item.id } });
      if (priceTiers !== undefined) await tx.catalogItemPriceTier.deleteMany({ where: { catalogItemId: item.id } });
      if (offer !== undefined) {
        await tx.catalogItemOffer.deleteMany({ where: { catalogItemId: item.id } });
        if (offer) await tx.catalogItemOffer.create({ data: { catalogItemId: item.id, discountType: offer.discountType, discountValue: offer.discountValue, startsAt: offer.startsAt, endsAt: offer.endsAt, minQuantity: offer.minQuantity ?? null, message: offer.message || null, isActive: offer.isActive } });
      }
      return tx.catalogItem.update({
        where: { id: item.id },
        data: {
          ...fields, ...(hasCustomUpdate ? { customization: Boolean(input.customization || fabricCustom || trimCustom) } : {}), ...(fabricDetails !== undefined ? { fabricDetails: fabricDetails as any } : {}), ...(trimDetails !== undefined ? { trimDetails: trimDetails as any } : {}), ...(productDetails !== undefined ? { productDetails: productDetails as any } : {}), ...(sizes !== undefined ? { sizes: sizes.join(",") } : {}),
          ...(colors !== undefined ? { colors: colors.join(",") } : {}),
          moderationStatus: "APPROVED", moderationNote: null,
          ...(additionalImageUrls !== undefined && additionalImageUrls.length ? { images: { create: additionalImageUrls.map((imageUrl, index) => ({ imageUrl, sortOrder: index + 1 })) } } : {}),
          ...(priceTiers !== undefined && priceTiers.length ? { priceTiers: { create: priceTiers.map(tier => ({ minQuantity: tier.minQuantity, maxQuantity: tier.maxQuantity ?? null, unitPrice: tier.unitPrice })) } } : {})
        },
        include: { images: { orderBy: { sortOrder: "asc" } }, priceTiers: { orderBy: { minQuantity: "asc" } }, offer: true }
      });
    });
    await audit("CATALOG_ITEM_UPDATED", "CatalogItem", item.id, req.auth!.userId, item.supplierProfile.organizationId);
    queueCatalogItemIndex(updated.id);
    await invalidateCachePattern("cache:suppliers:");
    return sendOk(res, updated);
  } catch (error) { next(error); }
}

export async function deleteCatalogItem(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await prisma.catalogItem.findUnique({ where: { id: String(req.params.itemId) }, include: { supplierProfile: true, priceTiers: { orderBy: { minQuantity: "asc" } } } });
    if (!item) throw new AppError(404, "Product not found");
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: item.supplierProfile.organizationId, role: "SUPPLIER", isActive: true },
      select: { id: true }
    });
    if (!membership) throw new AppError(403, "Active supplier membership required");
    await prisma.catalogItem.delete({ where: { id: item.id } });
    void removeCatalogItemFromIndex(item.id).catch(() => undefined);
    await audit("CATALOG_ITEM_DELETED", "CatalogItem", item.id, req.auth!.userId, item.supplierProfile.organizationId);
    await invalidateCachePattern("cache:suppliers:");
    return sendOk(res, { deleted: true, id: item.id });
  } catch (error) { next(error); }
}

export async function listMarketplaceCategories(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      group: z.enum(["SUPPLIER_SOURCING", "PRODUCT_GARMENT"]).optional(),
      includeInactive: z.enum(["true", "false"]).optional(),
    }).parse(req.query);

    await ensureMarketplaceCategoriesSeeded();

    const where: { categoryGroup?: "SUPPLIER_SOURCING" | "PRODUCT_GARMENT"; isActive?: boolean } = {};
    if (query.group) where.categoryGroup = query.group;
    if (query.includeInactive !== "true") where.isActive = true;

    const categories = await prisma.marketplaceCategory.findMany({
      where,
      orderBy: [{ categoryGroup: "asc" }, { displayOrder: "asc" }],
    });

    const supplierSourcing = categories.filter(c => c.categoryGroup === "SUPPLIER_SOURCING");
    const productGarment = categories.filter(c => c.categoryGroup === "PRODUCT_GARMENT");

    sendOk(res, {
      categories,
      supplierSourcing,
      productGarment,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMarketplaceProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      category: z.string().trim().max(100).optional(),
      categorySlug: z.string().trim().max(100).optional(),
      businessCategory: z.enum(["Garments", "Fabrics", "Sampling", "Trims"]).optional(),
      supplierProfileId: z.string().trim().min(1).max(100).optional(),
      gender: z.string().trim().max(30).optional(),
      q: z.string().trim().max(120).optional(),
      minMoq: z.coerce.number().int().positive().optional(),
      maxMoq: z.coerce.number().int().positive().optional(),
      maxPrice: z.coerce.number().positive().optional(),
      minPrice: z.coerce.number().nonnegative().optional(),
      supplierType: z.string().trim().max(80).optional(),
      city: z.string().trim().max(100).optional(),
      customization: z.enum(["true", "false"]).optional(),
      stockType: z.enum(["READY_STOCK", "MADE_TO_ORDER"]).optional(),
      sort: z.enum(["RECOMMENDED", "PRICE_LOW", "PRICE_HIGH", "NEWEST", "LOW_MOQ", "POPULAR", "SUPPLIER_AZ", "SUPPLIER_ZA"]).default("RECOMMENDED"),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(60).default(20)
    }).parse(req.query);
    const where: any = {
      isActive: true,
      moderationStatus: "APPROVED",
      supplierProfile: { organization: { verificationStatus: "APPROVED", members: { some: { role: "SUPPLIER", isActive: true } } } }
    };
    if (query.supplierProfileId) where.supplierProfileId = query.supplierProfileId;
    let resolvedCategory = query.category;
    let resolvedCategoryMode: "ALL" | "BUSINESS_CATEGORY" | "SUBCATEGORY" | "GENDER" | "KEYWORD" | null = null;
    if (query.categorySlug) {
      const catRecord = await prisma.marketplaceCategory.findUnique({ where: { slug: query.categorySlug } });
      if (catRecord) {
        if (catRecord.filterType === "ALL") {
          resolvedCategoryMode = "ALL";
          resolvedCategory = undefined;
        } else if (catRecord.filterType === "BUSINESS_CATEGORY" && catRecord.filterValue) {
          resolvedCategoryMode = "BUSINESS_CATEGORY";
          if (!query.businessCategory) where.businessCategory = catRecord.filterValue;
          resolvedCategory = undefined;
        } else if (catRecord.filterType === "GENDER" && catRecord.filterValue) {
          resolvedCategoryMode = "GENDER";
          if (!query.gender || query.gender === "All") {
            where.AND = [...(where.AND || []), { OR: [{ gender: catRecord.filterValue }, { gender: "Unisex" }] }];
          }
          resolvedCategory = undefined;
        } else if (catRecord.filterType === "KEYWORD" && catRecord.filterValue) {
          resolvedCategoryMode = "KEYWORD";
          resolvedCategory = catRecord.filterValue;
        } else if (catRecord.filterValue) {
          resolvedCategoryMode = "SUBCATEGORY";
          resolvedCategory = catRecord.filterValue;
        }
      } else {
        resolvedCategory = query.categorySlug;
      }
    }
    if (query.businessCategory) {
      // Category tabs must filter the product itself, not merely the supplier's
      // enabled business categories; otherwise products from other categories
      // owned by a multi-category supplier leak into this result set.
      where.businessCategory = query.businessCategory;
    }
    if (resolvedCategory && resolvedCategoryMode !== "ALL") {
      if (["Garments", "Fabrics", "Sampling", "Trims"].includes(resolvedCategory) && !query.businessCategory) {
        where.businessCategory = resolvedCategory;
      } else {
        const categoryTerms: Record<string, string[]> = {
          // Garments: exact supplier category labels, multi-tag variants, and buyer-facing aliases.
          "t-shirts": ["T-Shirts", "T-Shirt", "Tee", "Tees"],
          "polo t-shirts": ["Polo T-Shirts", "Polo T-Shirt", "Polo Shirts", "Polo Shirt", "Polo"],
          "polo shirts": ["Polo Shirts", "Polo Shirt", "Polo T-Shirts", "Polo T-Shirt", "Polo"],
          "dresses": ["Dresses", "Dress"],
          "dresses & kurtis": ["Dresses & Kurtis", "Dresses", "Dress", "Kurtis", "Kurti", "Tunic"],
          "shirts": ["Shirts", "Shirt", "Formal Shirts", "Formal Shirt", "Casual Shirts", "Casual Shirt"],
          "hoodies": ["Hoodies", "Hoodie", "Hoddies", "Hoddie"],
          "hoodies & sweatshirts": ["Hoodies & Sweatshirts", "Hoodies", "Hoodie", "Sweatshirts", "Sweatshirt", "Hoddies"],
          "sweatshirts": ["Sweatshirts", "Sweatshirt"],
          "tops": ["Tops", "Top", "Crop Top", "Crop Tops"],
          "kurtis": ["Kurtis", "Kurti"],
          "trousers": ["Trousers", "Trouser", "Pants", "Pant", "Chinos", "Cargo", "Cargo Pant", "Cargo Pants"],
          "shorts": ["Shorts", "Short"],
          "skirts": ["Skirts", "Skirt", "Scirts", "Scirt"],
          "co-ord sets": ["Co-ord Sets", "Co-ord Set", "Coord Set", "Coord Sets"],
          "casual wear": ["Casual Wear", "Co-ord Sets", "T-Shirts", "Polo T-Shirts", "Shirts", "Jeans", "Hoodies"],
          "formal wear": ["Formal Wear", "Blazers", "Blazer", "Suits", "Suit", "Formal Shirts", "Trousers"],
          "winter wear": ["Winter Wear", "Sweaters", "Sweater", "Pullover", "Cardigan", "Sweatshirts", "Hoodies", "Jackets", "Fleece"],
          "tracksuits": ["Tracksuits", "Tracksuit", "Track Suit"],
          "joggers": ["Joggers", "Jogger", "Track Pants", "Track Pant"],
          "leggings": ["Leggings", "Legging"],
          "jackets": ["Jackets", "Jacket", "Jackets & Coats", "Coats", "Coat", "Bomber", "Parka", "Blazer"],
          "blazers": ["Blazers", "Blazer"],
          "sweaters": ["Sweaters", "Sweater", "Pullover", "Cardigan"],
          "sweaters & pullovers": ["Sweaters & Pullovers", "Sweaters", "Sweater", "Pullover", "Cardigan"],
          "jeans": ["Jeans", "Jean", "Denim Jeans"],
          "denim & jeans": ["Jeans", "Denim", "Denim & Jeans", "Denim Jeans", "Denim Jacket"],
          "denim wear": ["Denim Wear", "Denim Jacket", "Denim Jeans", "Jeans", "Jean"],
          "activewear": ["Activewear", "Active Wear", "Sportswear", "Gym Wear", "Tracksuits", "Joggers", "Dri-Fit"],
          "sportswear & activewear": ["Activewear", "Active Wear", "Sportswear", "Gym Wear", "Tracksuits", "Joggers", "Dri-Fit"],
          "kidswear": ["Kidswear", "Kids Wear", "Kids"],
          "kids wear": ["Kids Wear", "Kidswear", "Kids"],
          "baby clothing": ["Baby Clothing", "Baby", "Infant", "Onesie", "Romper", "Newborn", "Kidswear"],
          "ethnic wear": ["Ethnic Wear", "Ethnic", "Kurta", "Lehenga", "Saree"],
          "suits": ["Suits", "Suit"],
          "nightwear": ["Nightwear", "Night Wear", "Sleepwear", "Pajama", "Pajamas"],
          "innerwear": ["Innerwear", "Inner Wear", "Loungewear", "Underwear", "Boxers", "Briefs", "Vest"],
          "innerwear & loungewear": ["Innerwear", "Inner Wear", "Loungewear", "Underwear", "Boxers", "Briefs", "Vest"],
          "uniforms": ["Uniforms", "Uniform", "Workwear", "Industrial Uniform", "School Uniform", "Scrubs"],
          "uniforms & workwear": ["Uniforms", "Uniform", "Workwear", "Industrial Uniform", "School Uniform", "Scrubs"],
          "cargo pants": ["Cargo Pants", "Cargo Pant", "Cargo"],
          "polo": ["Polo"],
          "bags & backpacks": ["Bags & Backpacks", "Backpack", "Bag", "Tote Bag", "Duffle Bag", "Canvas Bag"],
          "caps & hats": ["Caps & Hats", "Cap", "Caps", "Hat", "Hats", "Beanie", "Snapback"],
          "socks": ["Socks", "Sock", "Ankle Socks", "Crew Socks", "Hosiery"],
          "scarves & stoles": ["Scarves & Stoles", "Scarf", "Scarves", "Stole", "Stoles", "Shawl", "Dupatta"],
          "towels & bath linen": ["Towels & Bath Linen", "Towel", "Towels", "Bath Towel", "Terry Towel", "Bathrobe"],
          "bedsheets & home furnishing": ["Bedsheets & Home Furnishing", "Bedsheet", "Bedsheets", "Bed Linen", "Duvet", "Pillowcase", "Curtain"],
          // Supplier & Sourcing Categories
          "printing": ["Printing", "Screen Print", "Digital Print", "Sublimation", "DTG", "Rotary Print"],
          "embroidery": ["Embroidery", "Embroidered", "Patches & Badges", "Sequin", "Schiffli"],
          "packaging": ["Packaging", "Polybag", "Corrugated Box", "Carton", "Mailers"],
          "leather & synthetic": ["Leather & Synthetic", "Leather", "Faux Leather", "PU Leather", "Synthetic", "Suede"],
          "home textiles": ["Home Textiles", "Home Linen", "Curtain", "Cushion", "Bed", "Towel", "Bedsheet"],
          "sustainable": ["Sustainable", "Organic Cotton", "Recycled Polyester", "Bamboo", "Hemp", "Tencel", "Eco", "GOTS"],
          "sustainable materials": ["Sustainable", "Organic Cotton", "Recycled Polyester", "Bamboo", "Hemp", "Tencel", "Eco", "GOTS"],
          "machinery": ["Machinery", "Sewing Machine", "Overlock", "Loom", "Knitting Machine", "Cutting Machine"],
          "textile machinery": ["Machinery", "Sewing Machine", "Overlock", "Loom", "Knitting Machine", "Cutting Machine"],
          "washing": ["Washing", "Garment Wash", "Enzyme Wash", "Stone Wash", "Acid Wash", "Finishing", "Dyeing"],
          "washing & finishing": ["Washing", "Garment Wash", "Enzyme Wash", "Stone Wash", "Acid Wash", "Finishing", "Dyeing"],
          // Trims: buyer categories also include common supplier product-name variants.
          "buttons": ["Buttons", "Button", "Snap Buttons", "Press Buttons", "Shank Buttons", "Rivet Buttons", "Jeans Buttons"],
          "zippers": ["Zippers", "Zipper", "Zip", "Coil Zipper", "Nylon Zipper", "Metal Zipper", "Plastic Zipper", "Invisible Zipper", "Moulded Zipper", "Molded Zipper"],
          "buttons & zippers": ["Buttons & Zippers", "Buttons", "Button", "Zippers", "Zipper", "Snap Buttons", "Metal Zipper", "Coil Zipper"],
          "threads": ["Threads", "Thread", "Sewing Thread", "Embroidery Thread", "Overlock Thread", "Polyester Thread", "Cotton Thread"],
          "labels & tags": ["Labels & Tags", "Labels", "Label", "Tags", "Tag", "Woven Labels", "Printed Labels", "Care Labels", "Size Labels", "Brand Labels", "Hang Tags", "Price Tags"],
          "elastic bands": ["Elastic Bands", "Elastic Band", "Elastic", "Elastic Tape", "Tape", "Waistband Elastic", "Braided Elastic", "Knitted Elastic", "Woven Elastic"],
          "laces & ribbons": ["Laces & Ribbons", "Laces", "Lace", "Ribbons", "Ribbon", "Satin Ribbon", "Cotton Lace", "Decorative Lace", "Piping"],
          "drawstrings": ["Drawstrings & Cords", "Drawstrings", "Drawstring", "Cords", "Cord", "Drawcord", "Hoodie Cord", "Round Cord", "Flat Cord"],
          "drawstrings & cords": ["Drawstrings & Cords", "Drawstrings", "Drawstring", "Cords", "Cord", "Drawcord", "Hoodie Cord", "Round Cord", "Flat Cord"],
          "buckles & fasteners": ["Buckles & Fasteners", "Buckles", "Buckle", "Fasteners", "Fastener", "Slider", "Adjuster", "D-Ring", "D Ring", "Toggle", "Cord Stopper", "Hook Fastener"],
          "hooks & eyelets": ["Hooks & Eyelets", "Hooks", "Hook", "Eyelets", "Eyelet", "Grommets", "Metal Eyelets", "Bra Hooks", "Sewing Hooks"],
          "patches & badges": ["Patches & Badges", "Patches", "Patch", "Badges", "Badge", "Embroidered Patch", "Woven Badge", "Chenille Patch", "Applique"],
          "interlining": ["Interlining & Fusing", "Interlining", "Fusing", "Interfacing", "Fusible Interlining", "Non-fusible Interlining", "Chest Canvas"],
          "interlining & fusing": ["Interlining & Fusing", "Interlining", "Fusing", "Interfacing", "Fusible Interlining", "Non-fusible Interlining", "Chest Canvas"],
          "velcro": ["Velcro / Hook & Loop", "Velcro", "Hook & Loop", "Hook and Loop", "Loop Tape", "Hook Tape"],
          "velcro / hook & loop": ["Velcro / Hook & Loop", "Velcro", "Hook & Loop", "Hook and Loop", "Loop Tape", "Hook Tape"],
          // Fabrics: category labels plus common fabric names/variants. Matching stays
          // restricted to itemType, so composition such as "100% cotton" cannot leak
          // Denim or Polyester products into the Cotton category.
          "cotton": ["Cotton"],
          "denim": ["Denim", "Jeans Fabric"],
          "knitted": ["Knitted Fabric", "Knitted", "Knit", "Jersey", "Interlock", "Rib Knit", "French Terry"],
          "knitted fabric": ["Knitted Fabric", "Knitted", "Knit", "Jersey", "Interlock", "Rib Knit", "French Terry"],
          "knitted fabrics": ["Knitted Fabric", "Knitted", "Knit", "Jersey", "Interlock", "Rib Knit", "French Terry"],
          "polyester": ["Polyester"],
          "linen": ["Linen", "Flax"],
          "silk": ["Silk", "Mulberry Silk"],
          "woven": ["Woven Fabric", "Woven", "Poplin", "Twill", "Oxford", "Canvas", "Chambray", "Voile", "Satin", "Chiffon", "Georgette", "Organza", "Crepe"],
          "woven fabric": ["Woven Fabric", "Woven", "Poplin", "Twill", "Oxford", "Canvas", "Chambray", "Voile", "Satin", "Chiffon", "Georgette", "Organza", "Crepe"],
          "woven fabrics": ["Woven Fabric", "Woven", "Poplin", "Twill", "Oxford", "Canvas", "Chambray", "Voile", "Satin", "Chiffon", "Georgette", "Organza", "Crepe"],
          "fleece": ["Fleece", "Polar Fleece", "Micro Fleece", "Sherpa"],
          "rayon/viscose": ["Rayon / Viscose", "Rayon", "Viscose", "Modal", "Lyocell", "Tencel"],
          "rayon / viscose": ["Rayon / Viscose", "Rayon", "Viscose", "Modal", "Lyocell", "Tencel"],
          "wool": ["Wool", "Merino", "Cashmere"],
          "nylon": ["Nylon", "Polyamide"],
          "blended fabric": ["Blended Fabric", "Blended", "Blend", "Mixed Fabric", "Poly Cotton", "Cotton Polyester"],
          "non-woven fabric": ["Non-woven Fabric", "Non-woven", "Nonwoven"],
          "terry": ["Terry", "Terry Cloth", "Terry Knit"],
          "rib": ["Rib", "Rib Knit"],
          "spandex / elastane": ["Spandex / Elastane", "Spandex", "Elastane", "Lycra", "Stretch Fabric"]
        };
        const lowerCat = resolvedCategory.toLowerCase();
        const terms = categoryTerms[lowerCat] || [resolvedCategory];
        // Fabrics, Trims, and comma-separated Garments may use descriptive itemType labels.
        // For "shirts", avoid matching "T-Shirt" / "Sweatshirt" / "Overshirt" via substring.
        const categoryMatches: any[] = lowerCat === "shirts"
          ? [
              { itemType: { in: terms } },
              { itemType: { startsWith: "Shirt," } },
              { itemType: { startsWith: "Shirts," } },
              { itemType: { contains: ", Shirt" } },
            ]
          : resolvedCategoryMode === "KEYWORD"
            ? terms.flatMap(term => [
                { itemType: { contains: term } },
                { name: { contains: term } },
                { description: { contains: term } },
                { material: { contains: term } },
                { supplierProfile: { capabilities: { some: { capability: { name: { contains: term } } } } } },
              ])
            : ["Fabrics", "Trims", "Garments"].includes(query.businessCategory || "")
              ? terms.map(term => ({ itemType: { contains: term } }))
              : resolvedCategoryMode === "SUBCATEGORY"
                ? terms.flatMap(term => [
                    { itemType: { contains: term } },
                    { name: { contains: term } },
                  ])
                : [{ itemType: { in: terms } }];
        where.AND = [...(where.AND || []), { OR: categoryMatches }];
      }
    }
    if (query.gender && query.gender !== "All") where.gender = query.gender;
    const elasticSearchResult = query.q ? await searchCatalogIds({
      q: query.q,
      businessCategory: query.businessCategory,
      category: query.category,
      city: query.city,
      minMoq: query.minMoq,
      maxMoq: query.maxMoq,
      minPrice: query.minPrice,
      maxPrice: query.maxPrice,
      page: query.page,
      limit: query.limit,
    }) : null;
    if (query.q && elasticSearchResult && elasticSearchResult.ids.length > 0) {
      where.id = { in: elasticSearchResult.ids };
    } else if (query.q) {
      where.OR = [{ name: { contains: query.q } }, { description: { contains: query.q } }, { itemType: { contains: query.q } }, { material: { contains: query.q } }];
    }
    if (query.minMoq || query.maxMoq) where.moq = { ...(query.minMoq ? { gte: query.minMoq } : {}), ...(query.maxMoq ? { lte: query.maxMoq } : {}) };
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      const priceConditions: any[] = [];
      if (query.maxPrice !== undefined) priceConditions.push({ unitPrice: { lte: query.maxPrice } });
      if (query.minPrice !== undefined) priceConditions.push({ OR: [{ maxUnitPrice: { gte: query.minPrice } }, { maxUnitPrice: null, unitPrice: { gte: query.minPrice } }] });
      const tierPriceWhere = { unitPrice: { ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}), ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}) } };
      where.AND = [...(where.AND || []), { OR: [{ AND: priceConditions }, { priceTiers: { some: tierPriceWhere } }] }];
    }
    if (query.supplierType) where.supplierProfile.organization.businessType = { contains: query.supplierType };
    if (query.city) where.supplierProfile.organization.city = { contains: query.city };
    if (query.customization === "true") {
      where.AND = [...(where.AND || []), { OR: [
        { customization: true },
        { fabricDetails: { path: ["customization"], equals: true } },
        { fabricDetails: { path: ["customDyeing"], equals: true } },
        { fabricDetails: { path: ["customPrinting"], equals: true } },
        { fabricDetails: { path: ["privateLabel"], equals: true } },
        { trimDetails: { path: ["customColours"], equals: true } },
        { trimDetails: { path: ["customSize"], equals: true } },
        { trimDetails: { path: ["customLogo"], equals: true } },
        { trimDetails: { path: ["printing"], equals: true } },
        { trimDetails: { path: ["privateLabel"], equals: true } },
      ] }];
    } else if (query.customization === "false") {
      where.customization = false;
    }
    if (query.stockType) {
      where.AND = [...(where.AND || []), { OR: [
        { fabricDetails: { path: ["stockType"], equals: query.stockType } },
        { trimDetails: { path: ["stockType"], equals: query.stockType } },
        { productDetails: { path: ["stockType"], equals: query.stockType } }
      ] }];
    }
    const orderBy = query.sort === "PRICE_LOW" ? { unitPrice: "asc" as const }
      : query.sort === "PRICE_HIGH" ? { unitPrice: "desc" as const }
      : query.sort === "LOW_MOQ" ? { moq: "asc" as const }
      : query.sort === "POPULAR" ? { favorites: { _count: "desc" as const } }
      : query.sort === "SUPPLIER_AZ" ? { supplierProfile: { organization: { name: "asc" as const } } }
      : query.sort === "SUPPLIER_ZA" ? { supplierProfile: { organization: { name: "desc" as const } } }
      : { createdAt: "desc" as const };
    const [databaseItems, total] = await Promise.all([
      prisma.catalogItem.findMany({
        where, include: {
          images: { orderBy: { sortOrder: "asc" } },
          priceTiers: { orderBy: { minQuantity: "asc" } },
          offer: true,
          supplierProfile: { include: { organization: { select: { id: true, name: true, city: true, country: true, businessType: true, verificationStatus: true } } } }
        }, orderBy,
        ...(elasticSearchResult && elasticSearchResult.ids.length > 0 ? {} : { skip: (query.page - 1) * query.limit, take: query.limit }),
      }),
      prisma.catalogItem.count({ where })
    ]);
    const items = elasticSearchResult && elasticSearchResult.ids.length > 0
      ? query.sort === "RECOMMENDED"
        ? databaseItems
            .sort((a, b) => elasticSearchResult.ids.indexOf(a.id) - elasticSearchResult.ids.indexOf(b.id))
            .slice((query.page - 1) * query.limit, query.page * query.limit)
        : databaseItems.slice((query.page - 1) * query.limit, query.page * query.limit)
      : databaseItems;
    return sendOk(res, { items, total, page: query.page, limit: query.limit, pages: Math.ceil(total / query.limit) });
  } catch (error) { next(error); }
}

export async function getMarketplaceSearchSuggestions(req: Request, res: Response, next: NextFunction) {
  try {
    const parsed = z.object({ q: z.string().trim().min(2).max(80), limit: z.coerce.number().int().min(1).max(10).default(8) }).parse(req.query);
    const suggestions = await suggestCatalogTerms(parsed.q, parsed.limit);
    return sendOk(res, { suggestions });
  } catch (error) { next(error); }
}

export async function listMarketplaceFilterOptions(req: Request, res: Response, next: NextFunction) {
  try {
    const locations = await prisma.organization.findMany({
      where: {
        verificationStatus: "APPROVED",
        city: { not: null },
        members: { some: { role: "SUPPLIER", isActive: true } },
        supplierProfile: { catalogItems: { some: { isActive: true, moderationStatus: "APPROVED" } } }
      },
      select: { city: true },
      distinct: ["city"],
      orderBy: { city: "asc" }
    });
    return sendOk(res, { locations: locations.map(item => item.city).filter((city): city is string => Boolean(city)) });
  } catch (error) { next(error); }
}

export async function getMarketplaceProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const item = await prisma.catalogItem.findFirst({
      where: {
        id: String(req.params.productId), isActive: true, moderationStatus: "APPROVED",
        supplierProfile: { organization: { verificationStatus: "APPROVED", members: { some: { role: "SUPPLIER", isActive: true } } } }
      },
      include: {
        images: { orderBy: { sortOrder: "asc" } },
        priceTiers: { orderBy: { minQuantity: "asc" } },
        offer: true,
        reviews: { include: { buyer: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 8 },
        supplierProfile: {
          include: {
            certifications: { where: { status: "VERIFIED" }, orderBy: { createdAt: "desc" } },
            workforceResources: { orderBy: { resource: "asc" } },
            capabilities: { orderBy: [{ capabilityGroup: "asc" }, { value: "asc" }] },
            businessCategories: { orderBy: { category: "asc" } },
            organization: {
              select: {
                id: true, name: true, city: true, country: true, address: true,
                businessType: true, verificationStatus: true,
                businessMedia: {
                  where: { mediaType: { in: ["COMPANY_LOGO", "COVER_PHOTO", "COMPANY_PHOTO", "FACTORY_PHOTO", "WORK_PROCESS"] } },
                  orderBy: [{ mediaType: "asc" }, { sortOrder: "asc" }]
                }
              }
            }
          }
        }
      }
    });
    if (!item) throw new AppError(404, "Product not found or no longer available");

    const organizationId = item.supplierProfile.organizationId;
    // Fetch the supplier gallery directly by its organization ID so Product Details
    // receives the same saved media records used by the public Supplier Profile screen.
    const supplierBusinessMedia = await prisma.businessMedia.findMany({
      where: { organizationId },
      orderBy: [{ mediaType: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, mediaType: true, url: true, sortOrder: true }
    });
    const [sameSupplierProducts, relatedProducts, ratingSummary, ratingBreakdown, recentReviews] = await Promise.all([
      prisma.catalogItem.findMany({
        where: {
          supplierProfileId: item.supplierProfileId, id: { not: item.id },
          isActive: true, moderationStatus: "APPROVED"
        },
        include: {
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          priceTiers: { orderBy: { minQuantity: "asc" } },
          supplierProfile: { include: { organization: { select: { id: true, name: true, city: true, country: true, verificationStatus: true } } } }
        },
        orderBy: { createdAt: "desc" },
        take: 8
      }),
      prisma.catalogItem.findMany({
        where: {
          id: { not: item.id }, supplierProfileId: { not: item.supplierProfileId },
          businessCategory: item.businessCategory,
          itemType: item.itemType,
          isActive: true, moderationStatus: "APPROVED",
          supplierProfile: {
            organizationId: { not: organizationId },
            organization: { verificationStatus: "APPROVED", members: { some: { role: "SUPPLIER", isActive: true } } }
          }
        },
        include: {
          images: { orderBy: { sortOrder: "asc" }, take: 1 },
          priceTiers: { orderBy: { minQuantity: "asc" } },
          supplierProfile: { include: { organization: { select: { id: true, name: true, city: true, country: true, verificationStatus: true } } } }
        },
        orderBy: { createdAt: "desc" },
        take: 8
      }),
      prisma.review.aggregate({ where: { reviewedOrgId: organizationId }, _avg: { rating: true }, _count: { _all: true } }),
      prisma.review.groupBy({ by: ["rating"], where: { reviewedOrgId: organizationId }, _count: { _all: true } }),
      prisma.review.findMany({ where: { reviewedOrgId: organizationId }, orderBy: { createdAt: "desc" }, take: 6 })
    ]);
    const reviewerIds = [...new Set(recentReviews.map(review => review.reviewerOrgId))];
    const reviewers = reviewerIds.length
      ? await prisma.organization.findMany({ where: { id: { in: reviewerIds } }, select: { id: true, name: true } })
      : [];
    const reviewerNames = new Map(reviewers.map(row => [row.id, row.name]));
    const [productRatingSummary, productRatingBreakdown] = await Promise.all([
      prisma.catalogItemReview.aggregate({ where: { catalogItemId: item.id }, _avg: { rating: true }, _count: { _all: true } }),
      prisma.catalogItemReview.groupBy({ by: ["rating"], where: { catalogItemId: item.id }, _count: { _all: true } })
    ]);
    const { reviews: rawProductReviews, ...productData } = item;

    return sendOk(res, {
      ...productData,
      supplierBusinessMedia,
      productRating: {
        average: productRatingSummary._avg.rating ?? null,
        count: productRatingSummary._count._all,
        breakdown: productRatingBreakdown.map(row => ({ rating: row.rating, count: row._count._all }))
      },
      productReviews: rawProductReviews.map(review => ({
        id: review.id, rating: review.rating, comment: review.comment, photoUrls: review.photoUrls,
        createdAt: review.createdAt, reviewerName: review.buyer.name
      })),
      supplierRating: {
        average: ratingSummary._avg.rating ?? null,
        count: ratingSummary._count._all,
        breakdown: ratingBreakdown.map(row => ({ rating: row.rating, count: row._count._all }))
      },
      supplierReviews: recentReviews.map(review => ({
        id: review.id, rating: review.rating, comment: review.comment, createdAt: review.createdAt,
        reviewerName: reviewerNames.get(review.reviewerOrgId) || "Verified buyer"
      })),
      moreFromVendor: sameSupplierProducts,
      relatedProducts
    });
  } catch (error) { next(error); }
}
