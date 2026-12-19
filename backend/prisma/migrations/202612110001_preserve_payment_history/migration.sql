-- Preserve payment ledger and refund history when business records are removed.
-- TiDB requires DROP and ADD of a same-named foreign key in separate ALTER statements.
-- This migration changes only foreign-key delete behavior; it does not modify payment rows.

ALTER TABLE `PaymentTransaction`
  DROP FOREIGN KEY `PaymentTransaction_purchaseOrderId_fkey`;

ALTER TABLE `PaymentTransaction`
  ADD CONSTRAINT `PaymentTransaction_purchaseOrderId_fkey`
    FOREIGN KEY (`purchaseOrderId`) REFERENCES `PurchaseOrder`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `PaymentPlan`
  DROP FOREIGN KEY `PaymentPlan_purchaseOrderId_fkey`;

ALTER TABLE `PaymentPlan`
  ADD CONSTRAINT `PaymentPlan_purchaseOrderId_fkey`
    FOREIGN KEY (`purchaseOrderId`) REFERENCES `PurchaseOrder`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `PaymentRefund`
  DROP FOREIGN KEY `PaymentRefund_paymentTransactionId_fkey`;

ALTER TABLE `PaymentRefund`
  ADD CONSTRAINT `PaymentRefund_paymentTransactionId_fkey`
    FOREIGN KEY (`paymentTransactionId`) REFERENCES `PaymentTransaction`(`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE;
