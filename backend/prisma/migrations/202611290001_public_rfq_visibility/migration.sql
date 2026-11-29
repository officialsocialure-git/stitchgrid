ALTER TABLE `Rfq` ADD COLUMN `isPublic` BOOLEAN NOT NULL DEFAULT true;

-- Preserve explicit/private RFQs during rollout. A responded invitation with a
-- matching quotation may be a legacy public response created by the old flow.
UPDATE `Rfq` r
SET `isPublic` = false
WHERE EXISTS (
  SELECT 1
  FROM `RfqInvitation` i
  WHERE i.`rfqId` = r.`id`
    AND (
      i.`status` <> 'RESPONDED'
      OR NOT EXISTS (
        SELECT 1
        FROM `Quotation` q
        WHERE q.`rfqId` = i.`rfqId`
          AND q.`supplierOrgId` = i.`supplierOrgId`
          AND ABS(TIMESTAMPDIFF(SECOND, q.`createdAt`, i.`invitedAt`)) <= 5
      )
    )
);
