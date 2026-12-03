CREATE TABLE `BuyerProductFavorite` (
  `id` VARCHAR(191) NOT NULL,
  `buyerOrgId` VARCHAR(191) NOT NULL,
  `catalogItemId` VARCHAR(191) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE INDEX `BuyerProductFavorite_buyerOrgId_catalogItemId_key` (`buyerOrgId`, `catalogItemId`),
  INDEX `BuyerProductFavorite_buyerOrgId_createdAt_idx` (`buyerOrgId`, `createdAt`),
  INDEX `BuyerProductFavorite_catalogItemId_idx` (`catalogItemId`),
  CONSTRAINT `BuyerProductFavorite_buyerOrgId_fkey` FOREIGN KEY (`buyerOrgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `BuyerProductFavorite_catalogItemId_fkey` FOREIGN KEY (`catalogItemId`) REFERENCES `CatalogItem`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;