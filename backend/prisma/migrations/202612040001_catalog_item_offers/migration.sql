CREATE TABLE `CatalogItemOffer` (
  `id` VARCHAR(191) NOT NULL,
  `catalogItemId` VARCHAR(191) NOT NULL,
  `discountType` ENUM('PERCENTAGE', 'FIXED') NOT NULL DEFAULT 'PERCENTAGE',
  `discountValue` DECIMAL(10, 2) NOT NULL,
  `startsAt` DATETIME(3) NOT NULL,
  `endsAt` DATETIME(3) NOT NULL,
  `minQuantity` INTEGER NULL,
  `message` VARCHAR(180) NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `CatalogItemOffer_catalogItemId_key`(`catalogItemId`),
  INDEX `CatalogItemOffer_isActive_startsAt_endsAt_idx`(`isActive`, `startsAt`, `endsAt`),
  PRIMARY KEY (`id`),
  CONSTRAINT `CatalogItemOffer_catalogItemId_fkey` FOREIGN KEY (`catalogItemId`) REFERENCES `CatalogItem`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
