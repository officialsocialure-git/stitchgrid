import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { AppError, sendOk } from "../utils/http";

async function getBuyerOrganizationId(userId: string) {
  const membership = await prisma.organizationMember.findFirst({
    where: { userId, role: "BUYER", isActive: true },
    orderBy: { createdAt: "desc" },
    select: { organizationId: true }
  });
  if (!membership) throw new AppError(403, "Active buyer organization membership required");
  return membership.organizationId;
}

export async function listBuyerProductFavorites(req: Request, res: Response, next: NextFunction) {
  try {
    const buyerOrgId = await getBuyerOrganizationId(req.auth!.userId);
    const favorites = await prisma.buyerProductFavorite.findMany({
      where: { buyerOrgId },
      select: { catalogItemId: true, createdAt: true },
      orderBy: { createdAt: "desc" }
    });
    return sendOk(res, { items: favorites.map(item => item.catalogItemId) });
  } catch (error) { next(error); }
}

export async function saveBuyerProductFavorite(req: Request, res: Response, next: NextFunction) {
  try {
    const buyerOrgId = await getBuyerOrganizationId(req.auth!.userId);
    const productId = String(req.params.productId || "");
    if (!productId) throw new AppError(400, "Product ID is required");
    const product = await prisma.catalogItem.findFirst({
      where: {
        id: productId,
        isActive: true,
        moderationStatus: "APPROVED",
        supplierProfile: { organization: { verificationStatus: "APPROVED", members: { some: { role: "SUPPLIER", isActive: true } } } }
      },
      select: { id: true }
    });
    if (!product) throw new AppError(404, "Approved marketplace product not found");
    await prisma.buyerProductFavorite.upsert({
      where: { buyerOrgId_catalogItemId: { buyerOrgId, catalogItemId: productId } },
      create: { buyerOrgId, catalogItemId: productId },
      update: {}
    });
    return sendOk(res, { productId, saved: true }, 201);
  } catch (error) { next(error); }
}

export async function removeBuyerProductFavorite(req: Request, res: Response, next: NextFunction) {
  try {
    const buyerOrgId = await getBuyerOrganizationId(req.auth!.userId);
    const productId = String(req.params.productId || "");
    if (!productId) throw new AppError(400, "Product ID is required");
    await prisma.buyerProductFavorite.deleteMany({ where: { buyerOrgId, catalogItemId: productId } });
    return sendOk(res, { productId, saved: false });
  } catch (error) { next(error); }
}
