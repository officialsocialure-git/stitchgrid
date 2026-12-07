CREATE TABLE `MarketplaceCategory` (
  `id` VARCHAR(191) NOT NULL,
  `name` VARCHAR(100) NOT NULL,
  `slug` VARCHAR(120) NOT NULL,
  `categoryGroup` ENUM('SUPPLIER_SOURCING', 'PRODUCT_GARMENT') NOT NULL,
  `imageRef` VARCHAR(255) NOT NULL,
  `displayOrder` INTEGER NOT NULL,
  `isActive` BOOLEAN NOT NULL DEFAULT true,
  `filterType` VARCHAR(30) NOT NULL DEFAULT 'SUBCATEGORY',
  `filterValue` VARCHAR(120) NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `MarketplaceCategory_slug_key`(`slug`),
  INDEX `MarketplaceCategory_categoryGroup_isActive_displayOrder_idx`(`categoryGroup`, `isActive`, `displayOrder`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
