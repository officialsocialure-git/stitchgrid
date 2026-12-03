CREATE TABLE `CatalogItemReview` (
  `id` VARCHAR(191) NOT NULL,
  `catalogItemId` VARCHAR(191) NOT NULL,
  `buyerOrgId` VARCHAR(191) NOT NULL,
  `rating` INTEGER NOT NULL,
  `comment` TEXT NULL,
  `photoUrls` JSON NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `CatalogItemReview_catalogItemId_buyerOrgId_key` (`catalogItemId`, `buyerOrgId`),
  INDEX `CatalogItemReview_catalogItemId_createdAt_idx` (`catalogItemId`, `createdAt`),
  INDEX `CatalogItemReview_buyerOrgId_createdAt_idx` (`buyerOrgId`, `createdAt`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `CatalogItemReview`
  ADD CONSTRAINT `CatalogItemReview_catalogItemId_fkey`
  FOREIGN KEY (`catalogItemId`) REFERENCES `CatalogItem`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `CatalogItemReview`
  ADD CONSTRAINT `CatalogItemReview_buyerOrgId_fkey`
  FOREIGN KEY (`buyerOrgId`) REFERENCES `Organization`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;
