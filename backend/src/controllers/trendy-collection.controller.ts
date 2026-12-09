import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AppError, sendOk } from "../utils/http";

async function supplierOrganization(req: Request) {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId: req.auth!.userId, role: "SUPPLIER", isActive: true, ...(req.auth?.organizationId ? { organizationId: req.auth.organizationId } : {}) },
    select: { organizationId: true },
    orderBy: { createdAt: "asc" },
  });
  if (!membership) throw new AppError(403, "Active supplier membership required");
  return membership.organizationId;
}

export async function getMyTrendyCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = await supplierOrganization(req);
    const item = await prisma.trendyCollection.findUnique({ where: { organizationId } });
    return sendOk(res, item);
  } catch (error) { next(error); }
}

export async function deleteMyTrendyCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const organizationId = await supplierOrganization(req);
    await prisma.trendyCollection.deleteMany({ where: { organizationId } });
    return sendOk(res, { deleted: true });
  } catch (error) { next(error); }
}

export async function upsertMyTrendyCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      imageUrl: z.string().url().max(2000),
      images: z.array(z.string().url().max(2000)).min(1).max(3).optional(),
      imageNames: z.array(z.string().trim().min(3).max(25)).min(1).max(3),
      productLinks: z.array(z.object({
        imageUrl: z.string().url().max(2000),
        productId: z.string().min(1).max(100),
      })).min(1).max(3),
      isActive: z.boolean().optional(),
    }).parse(req.body);
    const organizationId = await supplierOrganization(req);
    const [existing, organization, supplierProfile] = await Promise.all([
      prisma.trendyCollection.findUnique({ where: { organizationId } }),
      prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true } }),
      prisma.supplierProfile.findUnique({ where: { organizationId }, select: { id: true } }),
    ]);
    if (!organization) throw new AppError(404, "Supplier organization not found");
    if (!supplierProfile) throw new AppError(400, "Create your supplier profile and products before linking a Trendy Collection.");
    const nextImages = input.images?.length ? input.images : [input.imageUrl];
    if (input.imageNames.length !== nextImages.length) {
      throw new AppError(400, "Add a name between 3 and 25 characters for every collection image.");
    }
    if (input.productLinks.length !== nextImages.length ||
        input.productLinks.some((link, index) => link.imageUrl !== nextImages[index]) ||
        new Set(input.productLinks.map(link => link.productId)).size !== input.productLinks.length) {
      throw new AppError(400, "Link one different approved product to every collection image.");
    }
    const productIds = input.productLinks.map(link => link.productId);
    const ownedProducts = await prisma.catalogItem.findMany({
      where: {
        id: { in: productIds },
        supplierProfileId: supplierProfile.id,
        isActive: true,
        moderationStatus: "APPROVED",
      },
      select: { id: true },
    });
    if (ownedProducts.length !== productIds.length) {
      throw new AppError(400, "Only your active, admin-approved catalog products can be linked to Trending Creator images.");
    }
    const existingImages = Array.isArray(existing?.images) ? existing.images as string[] : [existing?.imageUrl].filter(Boolean) as string[];
    const existingLinks = Array.isArray(existing?.productLinks) ? existing.productLinks : [];
    const contentChanged = !existing ||
      existing.imageUrl !== input.imageUrl ||
      JSON.stringify(existingImages) !== JSON.stringify(nextImages) ||
      JSON.stringify(existing?.imageNames ?? []) !== JSON.stringify(input.imageNames) ||
      JSON.stringify(existingLinks) !== JSON.stringify(input.productLinks);
    const item = await prisma.trendyCollection.upsert({
      where: { organizationId },
      create: { organizationId, name: organization.name, description: null, imageUrl: input.imageUrl, images: nextImages, imageNames: input.imageNames, productLinks: input.productLinks, isActive: false, status: "PENDING" },
      update: {
        name: organization.name,
        description: null,
        imageUrl: input.imageUrl,
        images: nextImages,
        imageNames: input.imageNames,
        productLinks: input.productLinks,
        status: contentChanged ? "PENDING" : (existing?.status ?? "PENDING"),
        isActive: !contentChanged && existing?.status === "APPROVED" ? (input.isActive ?? existing.isActive) : false,
        moderationNote: null,
      },
    });
    return sendOk(res, item, existing ? 200 : 201);
  } catch (error) { next(error); }
}

export async function listPublicTrendyCollections(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 8));
    const seed = String(req.query.seed || "stitchgrid").slice(0, 80);
    const where = {
      status: "APPROVED" as const,
      isActive: true,
      organization: { verificationStatus: "APPROVED" as const, members: { some: { role: "SUPPLIER" as const, isActive: true } } },
    };
    // A public Trending Creator tile represents one linked catalog product.
    // Legacy image-only collections remain stored but are not published as product tiles.
    const eligible = await prisma.trendyCollection.findMany({
      where,
      include: {
        organization: {
          select: {
            id: true, name: true, city: true, country: true,
            supplierProfile: {
              select: {
                catalogItems: {
                  where: { isActive: true, moderationStatus: "APPROVED" },
                  select: { id: true },
                },
              },
            },
          },
        },
      },
    });
    const cards = eligible.flatMap(collection => {
      const links = Array.isArray(collection.productLinks) ? collection.productLinks as { imageUrl?: string; productId?: string }[] : [];
      const approvedProductIds = new Set(collection.organization.supplierProfile?.catalogItems.map(product => product.id) || []);
      return links
        .filter(link => Boolean(link.imageUrl && link.productId && approvedProductIds.has(link.productId)))
        .map((link, index) => ({
          id: `${collection.id}:${link.productId}`,
          collectionId: collection.id,
          productId: link.productId!,
          imageUrl: link.imageUrl!,
          name: (Array.isArray(collection.imageNames) ? collection.imageNames as string[] : [])[index] || collection.name,
          description: collection.description,
          organization: {
            id: collection.organization.id,
            name: collection.organization.name,
            city: collection.organization.city,
            country: collection.organization.country,
          },
          imageIndex: index,
        }));
    });
    const seededScore = (value: string) => {
      let hash = 2166136261;
      const input = seed + ":" + value;
      for (let index = 0; index < input.length; index += 1) {
        hash ^= input.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
      }
      return hash >>> 0;
    };
    cards.sort((a, b) => seededScore(a.id) - seededScore(b.id));
    const total = cards.length;
    const items = cards.slice((page - 1) * limit, page * limit);
    return sendOk(res, { items, page, limit, total, hasMore: page * limit < total, rotationSeed: seed });
  } catch (error) { next(error); }
}

export async function listAdminTrendyCollections(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "";
    const allowed = ["PENDING", "APPROVED", "REJECTED", "HIDDEN"];
    const items = await prisma.trendyCollection.findMany({
      where: allowed.includes(status) ? { status: status as any } : {},
      include: { organization: { select: { id: true, name: true, verificationStatus: true } } },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      take: 200,
    });
    return sendOk(res, items);
  } catch (error) { next(error); }
}

export async function moderateTrendyCollection(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      status: z.enum(["APPROVED", "REJECTED", "HIDDEN"]),
      moderationNote: z.string().trim().max(500).optional(),
    }).parse(req.body);
    const existing = await prisma.trendyCollection.findUnique({
      where: { id: String(req.params.collectionId) },
      include: { organization: { select: { verificationStatus: true } } },
    });
    if (!existing) throw new AppError(404, "Trendy Collection not found");
    if (input.status === "APPROVED" && existing.organization.verificationStatus !== "APPROVED") {
      throw new AppError(409, "Supplier organization must be verified before its Trendy Collection can be approved");
    }
    if (input.status === "APPROVED") {
      const links = Array.isArray(existing.productLinks) ? existing.productLinks as { productId?: string }[] : [];
      if (!links.length || links.some(link => !link.productId)) {
        throw new AppError(409, "Link an approved catalog product to every Trendy Collection image before approval.");
      }
      const productIds = [...new Set(links.map(link => link.productId!))];
      const supplierProfile = await prisma.supplierProfile.findUnique({
        where: { organizationId: existing.organizationId },
        select: { id: true },
      });
      const approvedProducts = supplierProfile ? await prisma.catalogItem.count({
        where: {
          id: { in: productIds },
          supplierProfileId: supplierProfile.id,
          isActive: true,
          moderationStatus: "APPROVED",
        },
      }) : 0;
      if (approvedProducts !== productIds.length) {
        throw new AppError(409, "Every linked product must remain active and admin-approved before the collection can be published.");
      }
    }
    const item = await prisma.trendyCollection.update({
      where: { id: existing.id },
      data: { status: input.status, moderationNote: input.moderationNote || null, isActive: input.status === "APPROVED" },
    });
    return sendOk(res, item);
  } catch (error) { next(error); }
}
