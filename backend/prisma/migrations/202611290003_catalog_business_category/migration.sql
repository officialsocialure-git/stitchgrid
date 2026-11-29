ALTER TABLE `CatalogItem` ADD COLUMN `businessCategory` VARCHAR(40) NULL;

ALTER TABLE `CatalogItem` ADD INDEX `CatalogItem_supplierProfileId_businessCategory_idx` (`supplierProfileId`, `businessCategory`);
