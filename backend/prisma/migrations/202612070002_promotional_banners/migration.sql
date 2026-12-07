-- CreateTable
CREATE TABLE `PromotionalBanner` (
    `id` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `title` VARCHAR(140) NOT NULL,
    `subtitle` VARCHAR(220) NULL,
    `ctaLabel` VARCHAR(60) NOT NULL,
    `ctaDestination` VARCHAR(240) NOT NULL,
    `ctaParams` JSON NULL,
    `assetRef` VARCHAR(255) NOT NULL,
    `imageUrl` VARCHAR(2000) NULL,
    `displayOrder` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `animationType` ENUM('FABRIC_TO_FASHION', 'FLOATING_PRODUCTS', 'SLIDING_COLLECTION', 'STITCHING_MANUFACTURING', 'CARDS_3D_SHOWCASE', 'FADE_SLIDE') NOT NULL DEFAULT 'FADE_SLIDE',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PromotionalBanner_slug_key`(`slug`),
    INDEX `PromotionalBanner_isActive_displayOrder_idx`(`isActive`, `displayOrder`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
