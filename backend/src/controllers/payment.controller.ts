import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { AppError, sendOk } from "../utils/http";
import { audit } from "../services/audit";
import { emitToOrg, emitToOrgs, emitToRole, emitToUser } from "../services/realtime";
import { createRazorpayOrder, createRazorpayRefund, fetchRazorpayPayment, getRazorpayPublicKey, isRazorpayConfigured, verifyCheckoutSignature, verifyWebhookSignature } from "../services/razorpay";

const DEFAULT_PLAN = [
  { title: "Production Payment", sequence: 1, percentage: 0 },
  { title: "Final Payment", sequence: 2, percentage: 100 }
];

async function orderMembership(orderId: string, userId: string) {
  const order = await prisma.purchaseOrder.findUnique({ where: { id: orderId } });
  if (!order) throw new AppError(404, "Order not found");
  const membership = await prisma.organizationMember.findFirst({
    where: { userId, organizationId: { in: [order.buyerOrgId, order.supplierOrgId] }, isActive: true }
  });
  if (!membership) throw new AppError(403, "Order access denied");
  return { order, membership };
}

async function ensurePaymentPlan(orderId: string) {
  const order = await prisma.purchaseOrder.findUnique({ where: { id: orderId }, include: { paymentPlan: { include: { milestones: { orderBy: { sequence: "asc" } } } } } });
  if (!order) throw new AppError(404, "Order not found");
  const legacyTitles = new Set(["Order Confirmation", "Sample Approval", "Production Completion", "QC & Dispatch"]);
  const isLegacyPlan = Boolean(order.paymentPlan?.milestones.some(item => legacyTitles.has(item.title)));
  if (order.paymentPlan && !isLegacyPlan) return order.paymentPlan;

  const total = Number(order.totalAmount);
  if (order.paymentPlan) {
    // Preserve old test transactions as history; deleting their milestone rows
    // nulls the optional milestone reference without deleting the transaction.
    return prisma.$transaction(async tx => {
      await tx.paymentMilestone.deleteMany({ where: { paymentPlanId: order.paymentPlan!.id } });
      return tx.paymentPlan.update({
        where: { id: order.paymentPlan!.id },
        data: {
          totalAmount: order.totalAmount,
          currency: order.currency,
          milestones: { create: [
            { title: "Production Payment", sequence: 1, percentage: 0, amount: 0, status: "UPCOMING" },
            { title: "Final Payment", sequence: 2, percentage: 100, amount: total, status: "UPCOMING" }
          ] }
        },
        include: { milestones: { orderBy: { sequence: "asc" } } }
      });
    });
  }
  return prisma.paymentPlan.create({
    data: {
      purchaseOrderId: order.id,
      totalAmount: order.totalAmount,
      currency: order.currency,
      milestones: {
        create: DEFAULT_PLAN.map((item, index) => ({
          ...item,
          amount: index === DEFAULT_PLAN.length - 1
            ? total - DEFAULT_PLAN.slice(0, -1).reduce((sum, part) => sum + total * part.percentage / 100, 0)
            : total * item.percentage / 100,
          status: "UPCOMING" as const
        }))
      },
    },
    include: { milestones: { orderBy: { sequence: "asc" } } }
  });
}

export async function paymentDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    const memberships = await prisma.organizationMember.findMany({ where: { userId: req.auth!.userId, isActive: true } });
    const orgIds = memberships.map(m => m.organizationId);
    const activeRole = req.auth!.role;
    const supplierOrgIds = memberships.filter(m => m.role === "SUPPLIER").map(m => m.organizationId);
    const profile = activeRole === "SUPPLIER" && supplierOrgIds.length
      ? await prisma.supplierPaymentProfile.findUnique({ where: { organizationId: req.auth!.organizationId || supplierOrgIds[0] } })
      : null;
    const orders = await prisma.purchaseOrder.findMany({
      where: { OR: [{ buyerOrgId: { in: orgIds } }, { supplierOrgId: { in: orgIds } }] },
      include: {
        buyer: { select: { id: true, name: true } },
        supplier: { select: { id: true, name: true } },
        paymentPlan: { include: { milestones: { orderBy: { sequence: "asc" } } } },
        paymentTransactions: { where: { provider: { in: ["RAZORPAY", "MOCK_TEST"] } }, include: { refunds: true }, orderBy: { createdAt: "desc" } }
      },
      orderBy: { createdAt: "desc" }
    });
    // Normalize older 20/20/40/20 plans to the current supplier-set production/final flow.
    const legacyPlanOrders = orders.filter(order =>
      order.paymentPlan?.milestones.some(item => ["Order Confirmation", "Sample Approval", "Production Completion", "QC & Dispatch"].includes(item.title))
    );
    if (legacyPlanOrders.length > 0) {
      await Promise.all(
        legacyPlanOrders.map(async order => {
          order.paymentPlan = await ensurePaymentPlan(order.id);
        })
      );
    }
    return sendOk(res, {
      provider: env.MOCK_PAYMENTS_ENABLED ? "MOCK_TEST" : isRazorpayConfigured() ? "RAZORPAY" : "NONE",
      paymentMode: env.MOCK_PAYMENTS_ENABLED ? "MOCK_TEST" : isRazorpayConfigured() ? "RAZORPAY" : "DISABLED",
      mockPaymentsEnabled: Boolean(env.MOCK_PAYMENTS_ENABLED),
      checkoutConfigured: !env.MOCK_PAYMENTS_ENABLED && isRazorpayConfigured(),
      razorpayKeyId: env.MOCK_PAYMENTS_ENABLED || !isRazorpayConfigured() ? null : getRazorpayPublicKey(),
      supplierSetup: profile || { status: "NOT_STARTED", kycStatus: "NOT_STARTED", settlementStatus: "NOT_STARTED" },
      orders
    });
  } catch (e) { next(e); }
}

export async function getOrCreatePaymentPlan(req: Request, res: Response, next: NextFunction) {
  try {
    const { order, membership } = await orderMembership(String(req.params.orderId), req.auth!.userId);
    if (membership.role !== "BUYER" || membership.organizationId !== order.buyerOrgId) throw new AppError(403, "Only the buyer can set the payment plan.");
    const plan = await ensurePaymentPlan(order.id);
    return sendOk(res, plan);
  } catch (e) { next(e); }
}

export async function setProductionAmount(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ amount: z.coerce.number().positive().max(999999999) }).parse(req.body);
    const order = await prisma.purchaseOrder.findUnique({ where: { id: String(req.params.orderId) }, include: { samples: { orderBy: { updatedAt: "desc" } }, paymentPlan: { include: { milestones: { include: { transactions: true } } } } } });
    if (!order) throw new AppError(404, "Purchase order not found.");
    const supplier = await prisma.organizationMember.findFirst({ where: { userId: req.auth!.userId, organizationId: order.supplierOrgId, role: "SUPPLIER", isActive: true } });
    if (!supplier) throw new AppError(403, "Only the order supplier can set the production payment amount.");
    if (order.status !== "SAMPLE_APPROVED" && !order.samples.some(sample => sample.status === "APPROVED")) throw new AppError(409, "The buyer must approve the sample before production payment can be set.");
    if (order.currency !== "INR") throw new AppError(400, "Mock production payments currently support INR only.");
    const total = Number(order.totalAmount);
    const productionAmount = Math.round(input.amount * 100) / 100;
    if (productionAmount <= 0 || productionAmount >= total) throw new AppError(400, "Production payment must be less than the total order value so a final balance remains.");
    if (order.paymentPlan?.milestones.some(m => m.transactions.length)) throw new AppError(409, "The payment schedule cannot be changed after a payment attempt has started.");
    const balance = Math.round((total - productionAmount) * 100) / 100;
    const plan = await prisma.$transaction(async tx => {
      const current = await tx.paymentPlan.findUnique({ where: { purchaseOrderId: order.id }, include: { milestones: true } });
      if (current) {
        await tx.paymentMilestone.deleteMany({ where: { paymentPlanId: current.id } });
        return tx.paymentPlan.update({
          where: { id: current.id },
          data: { totalAmount: order.totalAmount, currency: order.currency, milestones: { create: [
            { title: "Production Payment", sequence: 1, percentage: productionAmount / total * 100, amount: productionAmount, status: "DUE" },
            { title: "Final Payment", sequence: 2, percentage: balance / total * 100, amount: balance, status: "UPCOMING" }
          ] } },
          include: { milestones: { orderBy: { sequence: "asc" } } }
        });
      }
      return tx.paymentPlan.create({
        data: { purchaseOrderId: order.id, totalAmount: order.totalAmount, currency: order.currency, milestones: { create: [
          { title: "Production Payment", sequence: 1, percentage: productionAmount / total * 100, amount: productionAmount, status: "DUE" },
          { title: "Final Payment", sequence: 2, percentage: balance / total * 100, amount: balance, status: "UPCOMING" }
        ] } },
        include: { milestones: { orderBy: { sequence: "asc" } } }
      });
    });
    await prisma.orderEvent.create({ data: { purchaseOrderId: order.id, eventType: "PRODUCTION_PAYMENT_AMOUNT_SET", note: `Supplier set production payment to ${productionAmount.toFixed(2)} ${order.currency}; final balance ${balance.toFixed(2)} ${order.currency}.`, actorUserId: req.auth!.userId } });
    const buyers = await prisma.organizationMember.findMany({ where: { organizationId: order.buyerOrgId, role: "BUYER", isActive: true }, select: { userId: true } });
    if (buyers.length) await prisma.notification.createMany({ data: buyers.map(member => ({ userId: member.userId, title: "Production payment due", body: `Supplier set the production payment for PO #${order.poNumber} to INR ${productionAmount.toFixed(2)}. Review and pay when ready.` })) });
    buyers.forEach(member => emitToUser(member.userId, "notification:new", { orderId: order.id, title: "Production payment due" }));
    emitToOrg(order.buyerOrgId, "payment:updated", { orderId: order.id, status: "DUE", stage: "PRODUCTION" });
    emitToOrg(order.supplierOrgId, "payment:updated", { orderId: order.id, status: "DUE", stage: "PRODUCTION" });
    await audit("PRODUCTION_PAYMENT_AMOUNT_SET", "PaymentPlan", plan.id, req.auth!.userId, order.supplierOrgId, { productionAmount, finalAmount: balance });
    return sendOk(res, plan);
  } catch (e) { next(e); }
}

export async function createMockSamplePayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!env.MOCK_PAYMENTS_ENABLED) throw new AppError(403, "Mock sample payments are disabled.");
    const input = z.object({ outcome: z.enum(["SUCCESS", "FAILED", "PENDING"]) }).parse(req.body);
    const sample = await prisma.sample.findUnique({ where: { id: String(req.params.sampleId) }, include: { purchaseOrder: { include: { quotation: { select: { sampleCost: true, currency: true } } } } } });
    if (!sample) throw new AppError(404, "Sample not found.");
    const buyer = await prisma.organizationMember.findFirst({ where: { userId: req.auth!.userId, organizationId: sample.purchaseOrder.buyerOrgId, role: "BUYER", isActive: true } });
    if (!buyer) throw new AppError(403, "Only the buyer can pay the sample amount.");
    if (["PENDING_ACCEPTANCE", "PO_CREATED", "CANCELLED"].includes(sample.purchaseOrder.status)) throw new AppError(409, "The supplier must accept the purchase order before sample payment can begin.");
    if (sample.purchaseOrder.currency !== "INR") throw new AppError(400, "Mock sample payments currently support INR only.");
    let meta: any = {};
    try { meta = sample.notes ? JSON.parse(sample.notes) : {}; } catch { meta = {}; }
    const samplePrice = Number(meta.samplePrice || sample.purchaseOrder.quotation?.sampleCost || 0);
    if (!Number.isFinite(samplePrice) || samplePrice <= 0) throw new AppError(409, "The supplier has not set the sample price yet.");
    if (meta.samplePaymentStatus === "PAID") throw new AppError(409, "The sample has already been paid.");
    const pendingId = meta.samplePaymentTransactionId as string | undefined;
    if (meta.samplePaymentStatus === "PENDING" && pendingId) {
      if (input.outcome === "PENDING") {
        const pending = await prisma.paymentTransaction.findUnique({ where: { id: pendingId } });
        return sendOk(res, { payment: pending, mode: "MOCK_TEST", message: "Sample payment is already pending." });
      }
      const status = input.outcome === "SUCCESS" ? "PAID" : "FAILED";
      const updated = await prisma.$transaction(async tx => {
        const claimed = await tx.sample.updateMany({ where: { id: sample.id, notes: sample.notes }, data: { notes: JSON.stringify({ ...meta, samplePaymentStatus: status }) } });
        if (claimed.count !== 1) throw new AppError(409, "Sample payment is being updated. Refresh and retry.");
        const paymentClaim = await tx.paymentTransaction.updateMany({ where: { id: pendingId, status: "PENDING" }, data: { status, capturedAt: status === "PAID" ? new Date() : null } });
        if (paymentClaim.count !== 1) throw new AppError(409, "This sample payment has already been resolved.");
        await tx.orderEvent.create({ data: { purchaseOrderId: sample.purchaseOrderId, eventType: "SAMPLE_PAYMENT_" + status, note: `Sample payment ${status.toLowerCase()} (${samplePrice.toFixed(2)} ${sample.purchaseOrder.currency})`, actorUserId: req.auth!.userId } });
        return tx.paymentTransaction.findUniqueOrThrow({ where: { id: pendingId } });
      });
      await audit("MOCK_SAMPLE_PAYMENT_" + input.outcome, "PaymentTransaction", updated.id, req.auth!.userId, sample.purchaseOrder.buyerOrgId, { mode: "MOCK_TEST", sampleId: sample.id });
      const suppliers = await prisma.organizationMember.findMany({ where: { organizationId: sample.purchaseOrder.supplierOrgId, role: "SUPPLIER", isActive: true }, select: { userId: true } });
      const title = status === "PAID" ? "Sample payment received" : status === "FAILED" ? "Sample payment failed" : "Sample payment pending";
      const body = status === "PAID"
        ? `Buyer sample payment for PO #${sample.purchaseOrder.poNumber} (${sample.purchaseOrder.currency} ${samplePrice.toFixed(2)}) is successful. Sample preparation and dispatch can now proceed. Order ID: ${sample.purchaseOrderId}. This is a simulated payment; no money was collected.`
        : `Buyer sample payment for PO #${sample.purchaseOrder.poNumber} (${sample.purchaseOrder.currency} ${samplePrice.toFixed(2)}) is ${status.toLowerCase()}. This is a simulated payment; no money was collected.`;
      if (suppliers.length) await prisma.notification.createMany({ data: suppliers.map(member => ({ userId: member.userId, title, body })) });
      suppliers.forEach(member => emitToUser(member.userId, "notification:new", { orderId: sample.purchaseOrderId, sampleId: sample.id, title }));
      const buyerTitle = status === "PAID" ? "Sample payment successful" : status === "FAILED" ? "Sample payment failed" : "Sample payment pending";
      const buyerMembers = await prisma.organizationMember.findMany({ where: { organizationId: sample.purchaseOrder.buyerOrgId, role: "BUYER", isActive: true }, select: { userId: true } });
      if (buyerMembers.length) await prisma.notification.createMany({ data: buyerMembers.map(member => ({ userId: member.userId, title: buyerTitle, body: `Your sample payment for PO #${sample.purchaseOrder.poNumber} is ${status.toLowerCase()}. No real money was collected.` })) });
      buyerMembers.forEach(member => emitToUser(member.userId, "notification:new", { orderId: sample.purchaseOrderId, sampleId: sample.id, title: buyerTitle }));
      emitToOrg(sample.purchaseOrder.buyerOrgId, "payment:updated", { orderId: sample.purchaseOrderId, sampleId: sample.id, paymentId: updated.id, status, stage: "SAMPLE", mode: "MOCK_TEST" });
      emitToOrg(sample.purchaseOrder.supplierOrgId, "payment:updated", { orderId: sample.purchaseOrderId, sampleId: sample.id, paymentId: updated.id, status, stage: "SAMPLE", mode: "MOCK_TEST" });
      return sendOk(res, { payment: updated, mode: "MOCK_TEST", message: status === "PAID" ? "Sample test payment successful. No money was collected." : "Sample test payment failed." });
    }
    const status = input.outcome === "SUCCESS" ? "PAID" : input.outcome === "FAILED" ? "FAILED" : "PENDING";
    const payment = await prisma.$transaction(async tx => {
      const transaction = await tx.paymentTransaction.create({ data: { purchaseOrderId: sample.purchaseOrderId, provider: "MOCK_TEST", providerRef: "MOCK-SAMPLE-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10), paymentMethod: "SAMPLE_PAYMENT", amount: samplePrice, currency: sample.purchaseOrder.currency, status, signatureVerified: false, capturedAt: status === "PAID" ? new Date() : null } });
      const claimed = await tx.sample.updateMany({ where: { id: sample.id, notes: sample.notes }, data: { notes: JSON.stringify({ ...meta, samplePaymentStatus: status, samplePaymentTransactionId: transaction.id }) } });
      if (claimed.count !== 1) throw new AppError(409, "Sample payment has already been started. Refresh and retry.");
      await tx.orderEvent.create({ data: { purchaseOrderId: sample.purchaseOrderId, eventType: "SAMPLE_PAYMENT_" + status, note: `Sample payment ${status.toLowerCase()} (${samplePrice.toFixed(2)} ${sample.purchaseOrder.currency})`, actorUserId: req.auth!.userId } });
      return transaction;
    });
    await audit("MOCK_SAMPLE_PAYMENT_" + input.outcome, "PaymentTransaction", payment.id, req.auth!.userId, sample.purchaseOrder.buyerOrgId, { mode: "MOCK_TEST", sampleId: sample.id });
    const suppliers = await prisma.organizationMember.findMany({ where: { organizationId: sample.purchaseOrder.supplierOrgId, role: "SUPPLIER", isActive: true }, select: { userId: true } });
    const title = status === "PAID" ? "Sample payment received" : status === "FAILED" ? "Sample payment failed" : "Sample payment pending";
    const body = status === "PAID"
      ? `Buyer sample payment for PO #${sample.purchaseOrder.poNumber} (${sample.purchaseOrder.currency} ${samplePrice.toFixed(2)}) is successful. Sample preparation and dispatch can now proceed. Order ID: ${sample.purchaseOrderId}. This is a simulated payment; no money was collected.`
      : `Buyer sample payment for PO #${sample.purchaseOrder.poNumber} (${sample.purchaseOrder.currency} ${samplePrice.toFixed(2)}) is ${status.toLowerCase()}. This is a simulated payment; no money was collected.`;
    if (suppliers.length) await prisma.notification.createMany({ data: suppliers.map(member => ({ userId: member.userId, title, body })) });
    suppliers.forEach(member => emitToUser(member.userId, "notification:new", { orderId: sample.purchaseOrderId, sampleId: sample.id, title }));
    const buyerTitle = status === "PAID" ? "Sample payment successful" : status === "FAILED" ? "Sample payment failed" : "Sample payment pending";
    const buyerMembers = await prisma.organizationMember.findMany({ where: { organizationId: sample.purchaseOrder.buyerOrgId, role: "BUYER", isActive: true }, select: { userId: true } });
    if (buyerMembers.length) await prisma.notification.createMany({ data: buyerMembers.map(member => ({ userId: member.userId, title: buyerTitle, body: `Your sample payment for PO #${sample.purchaseOrder.poNumber} is ${status.toLowerCase()}. No real money was collected.` })) });
    buyerMembers.forEach(member => emitToUser(member.userId, "notification:new", { orderId: sample.purchaseOrderId, sampleId: sample.id, title: buyerTitle }));
    emitToOrg(sample.purchaseOrder.buyerOrgId, "payment:updated", { orderId: sample.purchaseOrderId, sampleId: sample.id, paymentId: payment.id, status, stage: "SAMPLE", mode: "MOCK_TEST" });
    emitToOrg(sample.purchaseOrder.supplierOrgId, "payment:updated", { orderId: sample.purchaseOrderId, sampleId: sample.id, paymentId: payment.id, status, stage: "SAMPLE", mode: "MOCK_TEST" });
    return sendOk(res, { payment, mode: "MOCK_TEST", message: status === "PAID" ? "Sample test payment successful. No money was collected." : status === "FAILED" ? "Sample test payment failed." : "Sample test payment pending. Resolve it later from the same screen." }, 201);
  } catch (e) { next(e); }
}

export async function createMockMilestonePayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!env.MOCK_PAYMENTS_ENABLED) throw new AppError(403, "Test payments are disabled. Enable MOCK_PAYMENTS_ENABLED only in the test environment.");
    const input = z.object({ outcome: z.enum(["SUCCESS", "FAILED", "PENDING"]) }).parse(req.body);
    const milestone = await prisma.paymentMilestone.findUnique({
      where: { id: String(req.params.milestoneId) },
      include: { paymentPlan: { include: { purchaseOrder: true } }, transactions: { orderBy: { createdAt: "desc" } } }
    });
    if (!milestone) throw new AppError(404, "Payment milestone not found.");
    const order = milestone.paymentPlan.purchaseOrder;
    const buyer = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: order.buyerOrgId, role: "BUYER", isActive: true }
    });
    if (!buyer) throw new AppError(403, "Only the buyer can run a test payment.");
    if (order.currency !== "INR") throw new AppError(400, "Test payment currently supports INR orders only.");
    if (["PENDING_ACCEPTANCE", "PO_CREATED", "CANCELLED"].includes(order.status)) {
      throw new AppError(409, "The supplier must accept the purchase order before payment can begin.");
    }
    const existingPending = milestone.transactions.find(t => t.provider === "MOCK_TEST" && t.status === "PENDING");
    if (existingPending && input.outcome === "PENDING") {
      return sendOk(res, { payment: existingPending, mode: "MOCK_TEST", message: "This test payment is already pending." });
    }
    if (existingPending && input.outcome !== "PENDING") {
      const status = input.outcome === "SUCCESS" ? "PAID" : "FAILED";
      const mockTx1 = await prisma.$transaction(async tx => {
        const claimed = await tx.paymentTransaction.updateMany({
          where: { id: existingPending.id, provider: "MOCK_TEST", status: "PENDING" },
          data: { status, capturedAt: status === "PAID" ? new Date() : null }
        });
        if (claimed.count !== 1) throw new AppError(409, "This pending test payment has already been resolved.");
        const payment = await tx.paymentTransaction.findUnique({ where: { id: existingPending.id } });
        if (!payment) throw new AppError(404, "Pending test payment not found.");
        await tx.paymentMilestone.update({ where: { id: milestone.id }, data: { status } });
        await tx.orderEvent.create({ data: { purchaseOrderId: order.id, eventType: "PAYMENT_" + milestone.title.toUpperCase().replaceAll(" ", "_") + "_" + status, note: milestone.title + " payment " + status.toLowerCase(), actorUserId: req.auth!.userId } });
        if (status === "PAID" && milestone.title === "Production Payment") {
          await tx.purchaseOrder.updateMany({ where: { id: order.id, status: { in: ["ACCEPTED", "SAMPLE_APPROVED"] } }, data: { status: "PRODUCTION_STARTED" } });
        }
        const members = await tx.organizationMember.findMany({ where: { organizationId: order.supplierOrgId, role: "SUPPLIER", isActive: true }, select: { userId: true } });
        const notificationTitle = status === "PAID" ? "Test payment received" : status === "FAILED" ? "Test payment failed" : "Test payment pending";
        const notificationBody = "Buyer test payment for " + milestone.title + " on PO #" + order.poNumber + " is " + status.toLowerCase() + ". No real money was collected.";
        if (members.length) await tx.notification.createMany({ data: members.map(member => ({ userId: member.userId, title: notificationTitle, body: notificationBody })) });
        if (status === "PAID" && milestone.title === "Production Payment") {
          await tx.notification.createMany({
            data: members.map(member => ({
              userId: member.userId,
              title: "Quality inspection action available",
              body: `PO #${order.poNumber} is in production. Use Submit for Quality Inspection when production is ready for QC.`
            }))
          });
        }
        const buyerMembers = await tx.organizationMember.findMany({ where: { organizationId: order.buyerOrgId, role: "BUYER", isActive: true }, select: { userId: true } });
        if (buyerMembers.length) await tx.notification.createMany({ data: buyerMembers.map(member => ({ userId: member.userId, title: "Your " + notificationTitle.toLowerCase(), body: notificationBody })) });
        return { payment, supplierUserIds: members.map(m => m.userId), buyerUserIds: buyerMembers.map(m => m.userId), notificationTitle };
      });
      const { payment: updated, supplierUserIds, buyerUserIds, notificationTitle } = mockTx1;
      await audit("MOCK_PAYMENT_" + input.outcome, "PaymentTransaction", updated.id, req.auth!.userId, order.buyerOrgId, { mode: "MOCK_TEST", milestoneId: milestone.id });
      supplierUserIds.forEach(uid => emitToUser(uid, "notification:new", { orderId: order.id, milestoneId: milestone.id, title: notificationTitle }));
      buyerUserIds.forEach(uid => emitToUser(uid, "notification:new", { orderId: order.id, milestoneId: milestone.id, title: "Your " + notificationTitle.toLowerCase() }));
      emitToOrgs([order.buyerOrgId, order.supplierOrgId], "payment:updated", { orderId: order.id, milestoneId: milestone.id, paymentId: updated.id, status, mode: "MOCK_TEST" });
      if (status === "PAID" && milestone.title === "Production Payment") {
        emitToOrgs([order.buyerOrgId, order.supplierOrgId], "order:updated", { orderId: order.id, status: "PRODUCTION_STARTED" });
      }
      emitToRole("ADMIN", "payment:updated", { orderId: order.id, milestoneId: milestone.id, paymentId: updated.id, status, mode: "MOCK_TEST" });
      return sendOk(res, { payment: updated, mode: "MOCK_TEST", message: status === "PAID" ? "Test payment successful. No money was collected." : "Test payment failed. No money was collected." });
    }
    if (!["DUE", "APPROVED", "FAILED"].includes(milestone.status)) throw new AppError(409, "This milestone is not currently due for payment.");
    const status = input.outcome === "SUCCESS" ? "PAID" : input.outcome === "FAILED" ? "FAILED" : "PENDING";
    const milestoneStatus = status === "PENDING" ? "PAYMENT_PENDING" : status;
    const mockTx2 = await prisma.$transaction(async tx => {
      // Atomically claim the eligible milestone to prevent competing payment attempts.
      const claimed = await tx.paymentMilestone.updateMany({
        where: { id: milestone.id, status: { in: ["DUE", "APPROVED", "FAILED"] } },
        data: { status: milestoneStatus }
      });
      if (claimed.count !== 1) throw new AppError(409, "This milestone already has a payment attempt or is no longer eligible.");

      if (status === "PAID" && milestone.title === "Production Payment") {
        await tx.purchaseOrder.updateMany({ where: { id: order.id, status: { in: ["ACCEPTED", "SAMPLE_APPROVED"] } }, data: { status: "PRODUCTION_STARTED" } });
      }
      await tx.orderEvent.create({ data: { purchaseOrderId: order.id, eventType: "PAYMENT_" + milestone.title.toUpperCase().replaceAll(" ", "_") + "_" + status, note: milestone.title + " payment " + status.toLowerCase(), actorUserId: req.auth!.userId } });
      const payment = await tx.paymentTransaction.create({
        data: {
          purchaseOrderId: order.id, paymentMilestoneId: milestone.id, provider: "MOCK_TEST",
          providerRef: "MOCK-" + Date.now() + "-" + milestone.id.slice(-8),
          amount: milestone.amount, currency: order.currency, status, signatureVerified: false,
          paymentMethod: "TEST_SIMULATOR", capturedAt: status === "PAID" ? new Date() : null
        }
      });
      const members = await tx.organizationMember.findMany({ where: { organizationId: order.supplierOrgId, role: "SUPPLIER", isActive: true }, select: { userId: true } });
      const notificationTitle = status === "PAID" ? "Test payment received" : status === "FAILED" ? "Test payment failed" : "Test payment pending";
      const notificationBody = "Buyer test payment for " + milestone.title + " on PO #" + order.poNumber + " is " + status.toLowerCase() + ". No real money was collected.";
      if (members.length) await tx.notification.createMany({ data: members.map(member => ({ userId: member.userId, title: notificationTitle, body: notificationBody })) });
      const buyerMembers = await tx.organizationMember.findMany({ where: { organizationId: order.buyerOrgId, role: "BUYER", isActive: true }, select: { userId: true } });
      if (buyerMembers.length) await tx.notification.createMany({ data: buyerMembers.map(member => ({ userId: member.userId, title: "Your " + notificationTitle.toLowerCase(), body: notificationBody })) });
      return { payment, supplierUserIds: members.map(m => m.userId), buyerUserIds: buyerMembers.map(m => m.userId), notificationTitle };
    });
    const { payment: created, supplierUserIds, buyerUserIds, notificationTitle } = mockTx2;
    await audit("MOCK_PAYMENT_" + input.outcome, "PaymentTransaction", created.id, req.auth!.userId, order.buyerOrgId, { mode: "MOCK_TEST", milestoneId: milestone.id });
    supplierUserIds.forEach(uid => emitToUser(uid, "notification:new", { orderId: order.id, milestoneId: milestone.id, title: notificationTitle }));
    buyerUserIds.forEach(uid => emitToUser(uid, "notification:new", { orderId: order.id, milestoneId: milestone.id, title: "Your " + notificationTitle.toLowerCase() }));
    emitToOrgs([order.buyerOrgId, order.supplierOrgId], "payment:updated", { orderId: order.id, milestoneId: milestone.id, paymentId: created.id, status, mode: "MOCK_TEST" });
    if (status === "PAID" && milestone.title === "Production Payment") {
      emitToOrgs([order.buyerOrgId, order.supplierOrgId], "order:updated", { orderId: order.id, status: "PRODUCTION_STARTED" });
    }
    emitToRole("ADMIN", "payment:updated", { orderId: order.id, milestoneId: milestone.id, paymentId: created.id, status, mode: "MOCK_TEST" });
    const message = input.outcome === "SUCCESS" ? "Test payment successful. No money was collected." : input.outcome === "FAILED" ? "Test payment failed. No money was collected." : "Test payment is pending. You can simulate its final result later.";
    return sendOk(res, { payment: created, mode: "MOCK_TEST", message }, 201);
  } catch (e) { next(e); }
}

export async function createMilestoneCheckout(req: Request, res: Response, next: NextFunction) {
  try {
    if (env.MOCK_PAYMENTS_ENABLED) throw new AppError(403, "Razorpay checkout is disabled while MOCK_TEST payments are enabled.");
    const milestoneId = String(req.params.milestoneId);
    const milestone = await prisma.paymentMilestone.findUnique({
      where: { id: milestoneId },
      include: { paymentPlan: { include: { purchaseOrder: true } }, transactions: true }
    });
    if (!milestone) throw new AppError(404, "Payment milestone not found");
    const order = milestone.paymentPlan.purchaseOrder;
    const buyerMembership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: order.buyerOrgId, role: "BUYER", isActive: true }
    });
    if (!buyerMembership) throw new AppError(403, "Only the buyer can pay this milestone.");
    if (["PENDING_ACCEPTANCE", "PO_CREATED", "CANCELLED"].includes(order.status)) throw new AppError(409, "The supplier must accept the purchase order before payment can begin.");
    if (order.currency !== "INR") throw new AppError(400, "Razorpay Checkout is currently configured for INR orders only.");
    const resumable = milestone.transactions.find(t => t.status === "PENDING" && t.razorpayOrderId);
    if (resumable && milestone.status === "PAYMENT_PENDING") {
      return sendOk(res, { paymentId: resumable.id, razorpayOrderId: resumable.razorpayOrderId, amount: Math.round(Number(resumable.amount) * 100), currency: resumable.currency, keyId: getRazorpayPublicKey(), name: "STITCHGRID", description: `${milestone.title} - ${order.poNumber}`, prefill: {} });
    }
    if (!["DUE", "APPROVED", "FAILED"].includes(milestone.status)) throw new AppError(409, "This milestone is not currently due for payment.");
    if (milestone.transactions.some(t => ["CREATING", "CREATED", "PENDING", "CAPTURED", "PAID"].includes(t.status))) {
      throw new AppError(409, "A payment attempt already exists for this milestone.");
    }
    const amount = Number(milestone.amount);
    const payment = await prisma.paymentTransaction.create({
      data: { purchaseOrderId: order.id, paymentMilestoneId: milestone.id, provider: "RAZORPAY", amount, currency: order.currency, status: "CREATING" }
    });
    try {
      const razorpayOrder = await createRazorpayOrder(amount, payment.id, {
        stitchgridPaymentId: payment.id,
        purchaseOrderId: order.id,
        milestoneId: milestone.id,
        poNumber: order.poNumber
      });
      const updated = await prisma.paymentTransaction.update({
        where: { id: payment.id },
        data: { razorpayOrderId: razorpayOrder.id, providerRef: razorpayOrder.id, status: "PENDING" }
      });
      await prisma.paymentMilestone.update({ where: { id: milestone.id }, data: { status: "PAYMENT_PENDING" } });
      emitToOrg(order.buyerOrgId, "payment:updated", { orderId: order.id, milestoneId: milestone.id, paymentId: updated.id, status: "PENDING" });
      emitToOrg(order.supplierOrgId, "payment:updated", { orderId: order.id, milestoneId: milestone.id, paymentId: updated.id, status: "PENDING" });
      return sendOk(res, { paymentId: updated.id, razorpayOrderId: razorpayOrder.id, amount: razorpayOrder.amount, currency: razorpayOrder.currency, keyId: getRazorpayPublicKey(), name: "STITCHGRID", description: `${milestone.title} - ${order.poNumber}`, prefill: {} }, 201);
    } catch (error) {
      await prisma.paymentTransaction.update({ where: { id: payment.id }, data: { status: "FAILED" } });
      await prisma.paymentMilestone.update({ where: { id: milestone.id }, data: { status: milestone.status } });
      throw error;
    }
  } catch (e) { next(e); }
}

export async function verifyMilestonePayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (env.MOCK_PAYMENTS_ENABLED) throw new AppError(403, "Razorpay verification is disabled while MOCK_TEST payments are enabled.");
    const input = z.object({
      razorpay_order_id: z.string().min(1),
      razorpay_payment_id: z.string().min(1),
      razorpay_signature: z.string().min(1)
    }).parse(req.body);
    const payment = await prisma.paymentTransaction.findUnique({
      where: { razorpayOrderId: input.razorpay_order_id },
      include: { paymentMilestone: true, purchaseOrder: true }
    });
    if (!payment || !payment.paymentMilestone) throw new AppError(404, "Payment attempt not found.");
    const buyerMembership = await prisma.organizationMember.findFirst({
      where: { userId: req.auth!.userId, organizationId: payment.purchaseOrder.buyerOrgId, role: "BUYER", isActive: true }
    });
    if (!buyerMembership) throw new AppError(403, "Buyer payment verification access denied.");
    const valid = verifyCheckoutSignature(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature);
    if (!valid) throw new AppError(400, "Razorpay payment signature verification failed.", "PAYMENT_SIGNATURE_INVALID");
    if (payment.status === "PAID" && payment.razorpayPaymentId === input.razorpay_payment_id) return sendOk(res, payment);
    const providerPayment = await fetchRazorpayPayment(input.razorpay_payment_id);
    if (providerPayment.order_id !== input.razorpay_order_id || providerPayment.status !== "captured" || providerPayment.amount !== Math.round(Number(payment.amount) * 100) || providerPayment.currency !== payment.currency) {
      throw new AppError(400, "Razorpay payment is not captured for the expected order amount.", "PAYMENT_NOT_CAPTURED");
    }
    const verifyTx = await prisma.$transaction(async tx => {
      const txUpdated = await tx.paymentTransaction.update({
        where: { id: payment.id },
        data: { razorpayPaymentId: input.razorpay_payment_id, signatureVerified: true, status: "PAID", capturedAt: new Date() }
      });
      await tx.paymentMilestone.update({ where: { id: payment.paymentMilestoneId! }, data: { status: "PAID" } });
      const supplierMembers = await tx.organizationMember.findMany({ where: { organizationId: payment.purchaseOrder.supplierOrgId, role: "SUPPLIER", isActive: true }, select: { userId: true } });
      const buyerMembers = await tx.organizationMember.findMany({ where: { organizationId: payment.purchaseOrder.buyerOrgId, role: "BUYER", isActive: true }, select: { userId: true } });
      if (supplierMembers.length) await tx.notification.createMany({ data: supplierMembers.map(m => ({ userId: m.userId, title: "Milestone payment received", body: `Buyer payment for ${payment.paymentMilestone!.title} on PO #${payment.purchaseOrder.poNumber} has been verified.` })) });
      if (buyerMembers.length) await tx.notification.createMany({ data: buyerMembers.map(m => ({ userId: m.userId, title: "Payment released successfully", body: `Your payment for ${payment.paymentMilestone!.title} on PO #${payment.purchaseOrder.poNumber} has been successfully verified. This milestone is now marked as paid. Order ID: ${payment.purchaseOrderId}.` })) });
      return { txUpdated, supplierUserIds: supplierMembers.map(m => m.userId), buyerUserIds: buyerMembers.map(m => m.userId) };
    });
    const { txUpdated: updated, supplierUserIds: verifiedSupplierIds, buyerUserIds: verifiedBuyerIds } = verifyTx;
    await audit("RAZORPAY_PAYMENT_VERIFIED", "PaymentTransaction", updated.id, req.auth!.userId, payment.purchaseOrder.buyerOrgId, { razorpayPaymentId: input.razorpay_payment_id });
    verifiedSupplierIds.forEach(uid => emitToUser(uid, "notification:new", { orderId: payment.purchaseOrderId, milestoneId: payment.paymentMilestoneId, title: "Milestone payment received" }));
    verifiedBuyerIds.forEach(uid => emitToUser(uid, "notification:new", { orderId: payment.purchaseOrderId, milestoneId: payment.paymentMilestoneId, title: "Payment released successfully" }));
    emitToOrgs([payment.purchaseOrder.buyerOrgId, payment.purchaseOrder.supplierOrgId], "payment:updated", { orderId: payment.purchaseOrderId, milestoneId: payment.paymentMilestoneId, paymentId: payment.id, status: "PAID" });
    emitToRole("ADMIN", "payment:updated", { orderId: payment.purchaseOrderId, paymentId: payment.id, status: "PAID" });
    return sendOk(res, updated);
  } catch (e) { next(e); }
}

export async function submitMilestoneProof(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ proofUrl: z.string().min(1).max(2000).refine(value => value.startsWith("/uploads/") || value.startsWith("https://") || value.startsWith("http://"), "A valid uploaded file path or URL is required."), note: z.string().max(4000).optional() }).parse(req.body);
    const milestone = await prisma.paymentMilestone.findUnique({ where: { id: String(req.params.milestoneId) }, include: { paymentPlan: { include: { purchaseOrder: true } } } });
    if (!milestone) throw new AppError(404, "Milestone not found");
    const order = milestone.paymentPlan.purchaseOrder;
    const supplier = await prisma.organizationMember.findFirst({ where: { userId: req.auth!.userId, organizationId: order.supplierOrgId, role: "SUPPLIER", isActive: true } });
    if (!supplier) throw new AppError(403, "Supplier membership required.");
    if (!["UPCOMING", "REJECTED", "PROOF_SUBMITTED"].includes(milestone.status) || milestone.sequence === 1) throw new AppError(409, "This milestone is not ready for supplier proof.");
    const previousMilestone = await prisma.paymentMilestone.findFirst({ where: { paymentPlanId: milestone.paymentPlanId, sequence: milestone.sequence - 1 } });
    if (!previousMilestone || previousMilestone.status !== "PAID") throw new AppError(409, "The previous payment milestone must be paid before submitting this proof.");
    const updated = await prisma.paymentMilestone.update({ where: { id: milestone.id }, data: { proofUrl: input.proofUrl, completionNote: input.note, submittedAt: new Date(), status: "PROOF_SUBMITTED", rejectionReason: null } });
    emitToOrg(order.buyerOrgId, "payment:updated", { orderId: order.id, milestoneId: milestone.id, status: updated.status });
    emitToOrg(order.supplierOrgId, "payment:updated", { orderId: order.id, milestoneId: milestone.id, status: updated.status });
    emitToRole("ADMIN", "payment:updated", { orderId: order.id, milestoneId: milestone.id, status: updated.status });
    return sendOk(res, updated);
  } catch (e) { next(e); }
}

export async function reviewMilestoneProof(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ decision: z.enum(["APPROVE", "REJECT"]), reason: z.string().max(4000).optional() }).parse(req.body);
    const milestone = await prisma.paymentMilestone.findUnique({ where: { id: String(req.params.milestoneId) }, include: { paymentPlan: { include: { purchaseOrder: true } } } });
    if (!milestone) throw new AppError(404, "Milestone not found");
    const order = milestone.paymentPlan.purchaseOrder;
    const buyer = await prisma.organizationMember.findFirst({ where: { userId: req.auth!.userId, organizationId: order.buyerOrgId, role: "BUYER", isActive: true } });
    if (!buyer) throw new AppError(403, "Only the buyer can review milestone proof.");
    if (milestone.status !== "PROOF_SUBMITTED") throw new AppError(409, "There is no milestone proof awaiting review.");
    if (input.decision === "REJECT" && !input.reason?.trim()) throw new AppError(400, "Please provide a reason for rejection.");
    const updated = await prisma.paymentMilestone.update({
      where: { id: milestone.id },
      data: input.decision === "APPROVE"
        ? { status: "APPROVED", approvedAt: new Date(), rejectionReason: null }
        : { status: "REJECTED", rejectedAt: new Date(), rejectionReason: input.reason }
    });
    await audit("PAYMENT_MILESTONE_" + input.decision, "PaymentMilestone", milestone.id, req.auth!.userId, order.buyerOrgId, { reason: input.reason });
    emitToOrg(order.buyerOrgId, "payment:updated", { orderId: order.id, milestoneId: milestone.id, status: updated.status });
    emitToOrg(order.supplierOrgId, "payment:updated", { orderId: order.id, milestoneId: milestone.id, status: updated.status });
    emitToRole("ADMIN", "payment:updated", { orderId: order.id, milestoneId: milestone.id, status: updated.status });
    return sendOk(res, { ...updated, settlement: "PENDING_PROVIDER_ROUTE_APPROVAL" });
  } catch (e) { next(e); }
}

export async function updateSupplierPaymentSetup(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      accountHolderName: z.string().min(2).max(150),
      bankName: z.string().min(2).max(120),
      bankAccountLast4: z.string().regex(/^\d{4}$/),
      ifscMasked: z.string().min(4).max(20)
    }).parse(req.body);
    const membership = await prisma.organizationMember.findFirst({ where: { userId: req.auth!.userId, role: "SUPPLIER", isActive: true, ...(req.auth!.organizationId ? { organizationId: req.auth!.organizationId } : {}) } });
    if (!membership) throw new AppError(403, "Active supplier membership required.");
    const profile = await prisma.supplierPaymentProfile.upsert({
      where: { organizationId: membership.organizationId },
      create: { organizationId: membership.organizationId, ...input, status: "PENDING", kycStatus: "PENDING", settlementStatus: "PENDING", submittedAt: new Date() },
      update: { ...input, status: "PENDING", kycStatus: "PENDING", settlementStatus: "PENDING", submittedAt: new Date(), verifiedAt: null, rejectionReason: null }
    });
    await audit("SUPPLIER_PAYMENT_SETUP_SUBMITTED", "SupplierPaymentProfile", profile.id, req.auth!.userId, membership.organizationId);
    emitToOrg(membership.organizationId, "payment:setup_updated", { status: profile.status });
    emitToRole("ADMIN", "payment:setup_updated", { organizationId: membership.organizationId, status: profile.status });
    return sendOk(res, profile, 201);
  } catch (e) { next(e); }
}


export async function requestPaymentRefund(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ reason: z.string().min(5).max(2000) }).parse(req.body);
    const payment = await prisma.paymentTransaction.findUnique({ where: { id: String(req.params.transactionId) }, include: { purchaseOrder: true, refunds: true } });
    if (!payment || !["RAZORPAY", "MOCK_TEST"].includes(payment.provider)) throw new AppError(404, "Verified payment transaction not found.");
    if (env.MOCK_PAYMENTS_ENABLED && payment.provider !== "MOCK_TEST") throw new AppError(403, "External provider refunds are disabled while STITCHGRID test mode is active.");
    const buyer = await prisma.organizationMember.findFirst({ where: { userId: req.auth!.userId, organizationId: payment.purchaseOrder.buyerOrgId, role: "BUYER", isActive: true } });
    if (!buyer) throw new AppError(403, "Only the buyer can request a refund.");
    if (payment.status !== "PAID" || (payment.provider === "RAZORPAY" && !payment.razorpayPaymentId) || (payment.provider === "MOCK_TEST" && !env.MOCK_PAYMENTS_ENABLED)) throw new AppError(409, "Only an eligible paid transaction can be refunded.");
    if (payment.refunds.some(r => ["REQUESTED", "PROCESSING", "PROCESSED"].includes(r.status))) throw new AppError(409, "A refund request already exists for this transaction.");
    const refund = await prisma.$transaction(async tx => {
      // Reserve the paid transaction before creating a refund request. This makes
      // simultaneous Buyer taps idempotent and prevents multiple active refunds.
      const claimed = await tx.paymentTransaction.updateMany({
        where: { id: payment.id, status: "PAID" },
        data: { status: "REFUND_REQUESTED" }
      });
      if (claimed.count !== 1) throw new AppError(409, "A refund request already exists or this payment is no longer eligible.");
      return tx.paymentRefund.create({
        data: { paymentTransactionId: payment.id, amount: payment.amount, status: "REQUESTED", reason: input.reason }
      });
    });
    await audit("PAYMENT_REFUND_REQUESTED", "PaymentRefund", refund.id, req.auth!.userId, payment.purchaseOrder.buyerOrgId, { paymentTransactionId: payment.id });
    emitToRole("ADMIN", "payment:refund_updated", { refundId: refund.id, status: refund.status });
    emitToOrg(payment.purchaseOrder.buyerOrgId, "payment:refund_updated", { refundId: refund.id, status: refund.status });
    return sendOk(res, refund, 201);
  } catch (e) { next(e); }
}

export async function adminListPaymentRefunds(_req: Request, res: Response, next: NextFunction) {
  try {
    const items = await prisma.paymentRefund.findMany({
      include: { paymentTransaction: { include: { purchaseOrder: { include: { buyer: { select: { name: true } }, supplier: { select: { name: true } } } } } } },
      orderBy: { createdAt: "desc" }, take: 200
    });
    return sendOk(res, { items });
  } catch (e) { next(e); }
}

export async function adminProcessPaymentRefund(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({ decision: z.enum(["APPROVE", "REJECT"]), note: z.string().trim().max(2000).optional() }).parse(req.body);
    if (input.decision === "REJECT" && !input.note) throw new AppError(400, "A rejection note is required.");
    const refund = await prisma.paymentRefund.findUnique({ where: { id: String(req.params.refundId) }, include: { paymentTransaction: { include: { purchaseOrder: true, paymentMilestone: true } } } });
    if (!refund) throw new AppError(404, "Refund request not found.");
    if (refund.status !== "REQUESTED") throw new AppError(409, "This refund request has already been processed.");
    if (input.decision === "REJECT") {
      const rejected = await prisma.$transaction(async tx => {
        const claimed = await tx.paymentRefund.updateMany({
          where: { id: refund.id, status: "REQUESTED" },
          data: { status: "REJECTED", reason: (refund.reason || "") + "\nAdmin: " + input.note }
        });
        if (claimed.count !== 1) throw new AppError(409, "This refund request has already been processed.");
        await tx.paymentTransaction.updateMany({
          where: { id: refund.paymentTransaction.id, status: "REFUND_REQUESTED" },
          data: { status: "PAID" }
        });
        return tx.paymentRefund.findUniqueOrThrow({ where: { id: refund.id } });
      });
      await audit("PAYMENT_REFUND_REJECTED", "PaymentRefund", refund.id, req.auth!.userId);
      emitToRole("ADMIN", "payment:refund_updated", { refundId: refund.id, status: rejected.status });
      emitToOrg(refund.paymentTransaction.purchaseOrder.buyerOrgId, "payment:refund_updated", { refundId: refund.id, status: rejected.status });
      return sendOk(res, rejected);
    }
    const transaction = refund.paymentTransaction;
    if (env.MOCK_PAYMENTS_ENABLED && transaction.provider !== "MOCK_TEST") throw new AppError(403, "External provider refunds are disabled while STITCHGRID test mode is active.");
    if (transaction.provider === "MOCK_TEST") {
      if (!env.MOCK_PAYMENTS_ENABLED) throw new AppError(403, "Test refunds are disabled.");
      const claimed = await prisma.paymentRefund.updateMany({ where: { id: refund.id, status: "REQUESTED" }, data: { status: "PROCESSING" } });
      if (claimed.count !== 1) throw new AppError(409, "This refund request is already being processed.");
      const updated = await prisma.$transaction(async tx => {
        const result = await tx.paymentRefund.update({ where: { id: refund.id }, data: { status: "PROCESSED", reason: (refund.reason || "") + "\nAdmin: Simulated test refund approved." } });
        await tx.paymentTransaction.update({ where: { id: transaction.id }, data: { status: "REFUNDED" } });
        if (transaction.paymentMilestoneId) await tx.paymentMilestone.update({ where: { id: transaction.paymentMilestoneId }, data: { status: "REFUNDED" } });
        await tx.auditLog.create({ data: { action: "MOCK_PAYMENT_REFUND_PROCESSED", entityType: "PaymentRefund", entityId: refund.id, actorUserId: req.auth!.userId, organizationId: transaction.purchaseOrder.buyerOrgId, metadata: { mode: "MOCK_TEST" } } });
        return result;
      }).catch(async error => {
        await prisma.$transaction([
          prisma.paymentRefund.updateMany({ where: { id: refund.id, status: "PROCESSING" }, data: { status: "FAILED" } }),
          prisma.paymentTransaction.updateMany({ where: { id: transaction.id, status: "REFUND_REQUESTED" }, data: { status: "PAID" } })
        ]);
        throw error;
      });
      emitToRole("ADMIN", "payment:refund_updated", { refundId: refund.id, status: updated.status, mode: "MOCK_TEST" });
      emitToOrg(transaction.purchaseOrder.buyerOrgId, "payment:refund_updated", { refundId: refund.id, status: updated.status, mode: "MOCK_TEST" });
      emitToOrg(transaction.purchaseOrder.supplierOrgId, "payment:refund_updated", { refundId: refund.id, status: updated.status, mode: "MOCK_TEST" });
      return sendOk(res, updated);
    }
    if (!transaction.razorpayPaymentId || transaction.provider !== "RAZORPAY") throw new AppError(409, "The transaction is not eligible for a provider refund.");
    const claimed = await prisma.paymentRefund.updateMany({
      where: { id: refund.id, status: "REQUESTED" },
      data: { status: "PROCESSING" }
    });
    if (claimed.count !== 1) throw new AppError(409, "This refund request is already being processed.");
    try {
      const providerRefund = await createRazorpayRefund(transaction.razorpayPaymentId, Number(refund.amount), { stitchgridRefundId: refund.id, purchaseOrderId: transaction.purchaseOrderId });
      const status = providerRefund.status === "processed" ? "PROCESSED" : providerRefund.status === "failed" ? "FAILED" : "PROCESSING";
      const updated = await prisma.$transaction(async tx => {
        const result = await tx.paymentRefund.update({ where: { id: refund.id }, data: { providerRefundId: providerRefund.id, status } });
        if (status === "PROCESSED") {
          await tx.paymentTransaction.update({ where: { id: transaction.id }, data: { status: "REFUNDED" } });
          if (transaction.paymentMilestoneId) await tx.paymentMilestone.update({ where: { id: transaction.paymentMilestoneId }, data: { status: "REFUNDED" } });
        } else if (status === "FAILED") {
          await tx.paymentTransaction.updateMany({ where: { id: transaction.id, status: "REFUND_REQUESTED" }, data: { status: "PAID" } });
        }
        await tx.auditLog.create({
          data: {
            action: "PAYMENT_REFUND_APPROVED",
            entityType: "PaymentRefund",
            entityId: refund.id,
            actorUserId: req.auth!.userId,
            organizationId: transaction.purchaseOrder.buyerOrgId,
            metadata: { providerRefundId: providerRefund.id, status }
          }
        });
        return result;
      });
      emitToRole("ADMIN", "payment:refund_updated", { refundId: refund.id, status });
      emitToOrg(transaction.purchaseOrder.buyerOrgId, "payment:refund_updated", { refundId: refund.id, status });
      emitToOrg(transaction.purchaseOrder.supplierOrgId, "payment:refund_updated", { refundId: refund.id, status });
      return sendOk(res, updated);
    } catch (error) {
      await prisma.$transaction([
        prisma.paymentRefund.update({ where: { id: refund.id }, data: { status: "FAILED" } }),
        prisma.paymentTransaction.updateMany({ where: { id: transaction.id, status: "REFUND_REQUESTED" }, data: { status: "PAID" } })
      ]);
      throw error;
    }
  } catch (e) { next(e); }
}

export async function razorpayWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.header("x-razorpay-signature");
    if (!verifyWebhookSignature(rawBody, signature)) throw new AppError(400, "Invalid Razorpay webhook signature.", "WEBHOOK_SIGNATURE_INVALID");
    const eventId = req.header("x-razorpay-event-id");
    if (!eventId) throw new AppError(400, "Missing Razorpay event identifier.");
    const payload = req.body as any;
    const eventType = String(payload?.event || "unknown");
    const existing = await prisma.paymentWebhookEvent.findUnique({ where: { eventId } });
    if (existing?.processedAt) return sendOk(res, { received: true, duplicate: true });
    if (!existing) await prisma.paymentWebhookEvent.create({ data: { eventId, eventType, signatureValid: true, payload } });
    if (eventType === "payment.captured") {
      const entity = payload?.payload?.payment?.entity;
      const payment = entity?.id ? await prisma.paymentTransaction.findFirst({ where: { razorpayOrderId: entity.order_id }, include: { paymentMilestone: true, purchaseOrder: true } }) : null;
      if (payment && payment.status !== "PAID" && entity.amount === Math.round(Number(payment.amount) * 100) && entity.currency === payment.currency) {
        await prisma.$transaction(async tx => {
          await tx.paymentTransaction.update({ where: { id: payment.id }, data: { razorpayPaymentId: entity.id, status: "PAID", signatureVerified: true, paymentMethod: entity.method || null, capturedAt: new Date((entity.created_at || Math.floor(Date.now() / 1000)) * 1000) } });
          if (payment.paymentMilestone) {
            await tx.paymentMilestone.update({ where: { id: payment.paymentMilestone.id }, data: { status: "PAID" } });
          }
        });
        emitToOrg(payment.purchaseOrder.buyerOrgId, "payment:updated", { orderId: payment.purchaseOrderId, paymentId: payment.id, status: "PAID" });
        emitToOrg(payment.purchaseOrder.supplierOrgId, "payment:updated", { orderId: payment.purchaseOrderId, paymentId: payment.id, status: "PAID" });
        emitToRole("ADMIN", "payment:updated", { orderId: payment.purchaseOrderId, paymentId: payment.id, status: "PAID" });
      }
    } else if (eventType === "payment.failed") {
      const entity = payload?.payload?.payment?.entity;
      const payment = entity?.order_id ? await prisma.paymentTransaction.findFirst({ where: { razorpayOrderId: entity.order_id }, include: { paymentMilestone: true, purchaseOrder: true } }) : null;
      if (payment && payment.status !== "PAID") {
        await prisma.paymentTransaction.update({ where: { id: payment.id }, data: { status: "FAILED" } });
        if (payment.paymentMilestone) await prisma.paymentMilestone.update({ where: { id: payment.paymentMilestone.id }, data: { status: "FAILED" } });
        emitToOrg(payment.purchaseOrder.buyerOrgId, "payment:updated", { orderId: payment.purchaseOrderId, paymentId: payment.id, status: "FAILED" });
        emitToOrg(payment.purchaseOrder.supplierOrgId, "payment:updated", { orderId: payment.purchaseOrderId, paymentId: payment.id, status: "FAILED" });
      }
    } else if (eventType === "refund.processed" || eventType === "refund.failed") {
      const entity = payload?.payload?.refund?.entity;
      const refund = entity?.id ? await prisma.paymentRefund.findFirst({
        where: {
          OR: [
            { providerRefundId: entity.id },
            ...(entity.notes?.stitchgridRefundId ? [{ id: String(entity.notes.stitchgridRefundId) }] : [])
          ]
        },
        include: { paymentTransaction: { include: { purchaseOrder: true } } }
      }) : null;
      if (refund) {
        const status = eventType === "refund.processed" ? "PROCESSED" : "FAILED";
        await prisma.paymentRefund.update({ where: { id: refund.id }, data: { providerRefundId: entity.id, status } });
        if (status === "PROCESSED") {
          await prisma.paymentTransaction.update({ where: { id: refund.paymentTransactionId }, data: { status: "REFUNDED" } });
          if (refund.paymentTransaction.paymentMilestoneId) await prisma.paymentMilestone.update({ where: { id: refund.paymentTransaction.paymentMilestoneId }, data: { status: "REFUNDED" } });
        } else {
          await prisma.paymentTransaction.updateMany({ where: { id: refund.paymentTransactionId, status: "REFUND_REQUESTED" }, data: { status: "PAID" } });
        }
        emitToOrg(refund.paymentTransaction.purchaseOrder.buyerOrgId, "payment:refund_updated", { refundId: refund.id, status });
        emitToOrg(refund.paymentTransaction.purchaseOrder.supplierOrgId, "payment:refund_updated", { refundId: refund.id, status });
        emitToRole("ADMIN", "payment:refund_updated", { refundId: refund.id, status });
      }
    }
    await prisma.paymentWebhookEvent.update({ where: { eventId }, data: { processedAt: new Date() } });
    return sendOk(res, { received: true });
  } catch (e) { next(e); }
}
