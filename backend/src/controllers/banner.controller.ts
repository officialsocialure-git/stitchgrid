import { Request, Response, NextFunction } from "express";
import { Prisma, PromotionalBannerAnimation } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { AppError, sendOk } from "../utils/http";
import { ensurePromotionalBannersSeeded } from "../services/promotional-banners";

const animationTypeEnum = z.nativeEnum(PromotionalBannerAnimation);

const createBannerSchema = z.object({
  slug: z.string().trim().min(2).max(120),
  title: z.string().trim().min(2).max(140),
  subtitle: z.string().trim().max(220).nullable().optional(),
  ctaLabel: z.string().trim().min(1).max(60),
  ctaDestination: z.string().trim().min(1).max(240),
  ctaParams: z.record(z.string(), z.unknown()).nullable().optional(),
  assetRef: z.string().trim().min(1).max(255),
  imageUrl: z.string().trim().url().max(2000).nullable().optional(),
  displayOrder: z.coerce.number().int().min(1).default(1),
  isActive: z.boolean().default(true),
  animationType: animationTypeEnum.default(PromotionalBannerAnimation.FADE_SLIDE),
});

const updateBannerSchema = createBannerSchema.partial();

const reorderBannersSchema = z.object({
  orderedIds: z.array(z.string().trim().min(1)).min(1),
});

export async function listPromotionalBanners(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      includeInactive: z.enum(["true", "false"]).optional(),
    }).parse(req.query);

    await ensurePromotionalBannersSeeded();

    const where = query.includeInactive === "true" ? {} : { isActive: true };
    const banners = await prisma.promotionalBanner.findMany({
      where,
      orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    });

    sendOk(res, { banners });
  } catch (err) {
    next(err);
  }
}

export async function adminListPromotionalBanners(_req: Request, res: Response, next: NextFunction) {
  try {
    await ensurePromotionalBannersSeeded();
    const banners = await prisma.promotionalBanner.findMany({
      orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    });
    sendOk(res, { banners });
  } catch (err) {
    next(err);
  }
}

export async function adminCreatePromotionalBanner(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createBannerSchema.parse(req.body);
    const banner = await prisma.promotionalBanner.create({
      data: {
        slug: body.slug,
        title: body.title,
        subtitle: body.subtitle ?? null,
        ctaLabel: body.ctaLabel,
        ctaDestination: body.ctaDestination,
        ctaParams: (body.ctaParams ?? undefined) as Prisma.InputJsonValue | undefined,
        assetRef: body.assetRef,
        imageUrl: body.imageUrl ?? null,
        displayOrder: body.displayOrder,
        isActive: body.isActive,
        animationType: body.animationType,
      },
    });
    sendOk(res, { banner }, 201);
  } catch (err) {
    next(err);
  }
}

export async function adminUpdatePromotionalBanner(req: Request, res: Response, next: NextFunction) {
  try {
    const { bannerId } = z.object({ bannerId: z.string().trim().min(1) }).parse(req.params);
    const body = updateBannerSchema.parse(req.body);

    const existing = await prisma.promotionalBanner.findUnique({ where: { id: bannerId } });
    if (!existing) throw new AppError(404, "Promotional banner not found");

    const data: Prisma.PromotionalBannerUpdateInput = {
      ...(body.slug !== undefined ? { slug: body.slug } : {}),
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.subtitle !== undefined ? { subtitle: body.subtitle } : {}),
      ...(body.ctaLabel !== undefined ? { ctaLabel: body.ctaLabel } : {}),
      ...(body.ctaDestination !== undefined ? { ctaDestination: body.ctaDestination } : {}),
      ...(body.ctaParams !== undefined
        ? { ctaParams: body.ctaParams === null ? Prisma.JsonNull : (body.ctaParams as Prisma.InputJsonValue) }
        : {}),
      ...(body.assetRef !== undefined ? { assetRef: body.assetRef } : {}),
      ...(body.imageUrl !== undefined ? { imageUrl: body.imageUrl } : {}),
      ...(body.displayOrder !== undefined ? { displayOrder: body.displayOrder } : {}),
      ...(body.isActive !== undefined ? { isActive: body.isActive } : {}),
      ...(body.animationType !== undefined ? { animationType: body.animationType } : {}),
    };

    const banner = await prisma.promotionalBanner.update({
      where: { id: bannerId },
      data,
    });
    sendOk(res, { banner });
  } catch (err) {
    next(err);
  }
}

export async function adminDeletePromotionalBanner(req: Request, res: Response, next: NextFunction) {
  try {
    const { bannerId } = z.object({ bannerId: z.string().trim().min(1) }).parse(req.params);
    const existing = await prisma.promotionalBanner.findUnique({ where: { id: bannerId } });
    if (!existing) throw new AppError(404, "Promotional banner not found");
    await prisma.promotionalBanner.delete({ where: { id: bannerId } });
    sendOk(res, { deleted: true });
  } catch (err) {
    next(err);
  }
}

export async function adminReorderPromotionalBanners(req: Request, res: Response, next: NextFunction) {
  try {
    const { orderedIds } = reorderBannersSchema.parse(req.body);
    await prisma.$transaction(
      orderedIds.map((id, idx) =>
        prisma.promotionalBanner.update({
          where: { id },
          data: { displayOrder: idx + 1 },
        }),
      ),
    );
    const banners = await prisma.promotionalBanner.findMany({
      orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
    });
    sendOk(res, { banners });
  } catch (err) {
    next(err);
  }
}
