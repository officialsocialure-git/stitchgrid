CREATE TABLE `SupplierBusinessCategory` (
  `id` VARCHAR(191) NOT NULL,
  `supplierProfileId` VARCHAR(191) NOT NULL,
  `category` VARCHAR(40) NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE INDEX `SupplierBusinessCategory_supplierProfileId_category_key` (`supplierProfileId`, `category`),
  INDEX `SupplierBusinessCategory_category_idx` (`category`),
  PRIMARY KEY (`id`),
  CONSTRAINT `SupplierBusinessCategory_supplierProfileId_fkey`
    FOREIGN KEY (`supplierProfileId`) REFERENCES `SupplierProfile`(`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Backfill only exact business-category names; existing product-type rows remain untouched.
INSERT INTO `SupplierBusinessCategory` (`id`, `supplierProfileId`, `category`)
SELECT CONCAT('sbc_', SUBSTRING(MD5(CONCAT(sc.`supplierProfileId`, ':', sc.`category`)), 1, 24)),
       sc.`supplierProfileId`,
       sc.`category`
FROM `SupplierCategory` sc
WHERE sc.`category` IN ('Garments', 'Fabrics', 'Sampling', 'Trims');
