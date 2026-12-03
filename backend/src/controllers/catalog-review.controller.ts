import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AppError, sendOk } from "../utils/http";
import { audit } from "../services/audit";


export async function createCatalogItemReview(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      buyerOrgId: z.string().min(1),
      rating: z.coerce.number().int().min(1).max(5),
      comment: z.string().trim().max(3000).optional(),
      photoUrls: z.array(z.string().url().max(2000)).max(5).optional().default([])
    }).parse(req.body);
    const membership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: input.buyerOrgId, role: "BUYER", isActive: true },
      select: { id: true }
    });
    if (!membership) throw new AppError(403, "Active buyer membership required");

    const item = await prisma.catalogItem.findFirst({
      where: {
        id: String(req.params.productId), isActive: true, moderationStatus: "APPROVED",
        supplierProfile: { organization: { verificationStatus: "APPROVED" } }
      },
      select: { id: true }
    });
    if (!item) throw new AppError(404, "Product not found or no longer available");

    const completedOrder = await prisma.purchaseOrder.findFirst({
      where: {
        buyerOrgId: input.buyerOrgId,
        status: "COMPLETED",
        quotation: { rfq: { items: { some: { catalogItemId: item.id } } } }
      },
      select: { id: true }
    });
    if (!completedOrder) throw new AppError(403, "Only buyers with a completed order for this product can submit a verified review");

    const review = await prisma.catalogItemReview.upsert({
      where: { catalogItemId_buyerOrgId: { catalogItemId: item.id, buyerOrgId: input.buyerOrgId } },
      create: {
        catalogItemId: item.id, buyerOrgId: input.buyerOrgId,
        rating: input.rating, comment: input.comment || null, photoUrls: input.photoUrls
      },
      update: {
        rating: input.rating, comment: input.comment || null, photoUrls: input.photoUrls
      },
      include: { buyer: { select: { id: true, name: true } } }
    });
    await audit("CATALOG_ITEM_REVIEW_SUBMITTED", "CatalogItemReview", review.id, req.auth!.userId, input.buyerOrgId, { catalogItemId: item.id, rating: input.rating });
    return sendOk(res, {
      id: review.id, rating: review.rating, comment: review.comment, photoUrls: review.photoUrls,
      createdAt: review.createdAt, reviewerName: review.buyer.name
    }, 201);
  } catch (error) { next(error); }
}
