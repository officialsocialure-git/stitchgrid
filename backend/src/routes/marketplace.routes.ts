import { Router } from "express";
import { createSupplierReel, deleteSupplierReel, listMySupplierReels, listSupplierReelFeed, trackSupplierReelEvent, updateSupplierReel } from "../controllers/supplier-reel.controller";
import { getBuyerCart, addBuyerCartItem, updateBuyerCartItem, removeBuyerCartItem, clearBuyerCart, submitCartAsRfq } from "../controllers/cart.controller";
import { authenticate, optionalAuthenticate, requireRole } from "../middleware/auth";
import { createSupplierTestimonial, deleteSupplierTestimonial, listSupplierTestimonials, updateSupplierTestimonial } from "../controllers/testimonial.controller";
import { getMyTrendyCollection, upsertMyTrendyCollection, deleteMyTrendyCollection, listPublicTrendyCollections } from "../controllers/trendy-collection.controller";
import { createCatalogItem, listMyCatalogItems, updateCatalogItem, deleteCatalogItem, listMarketplaceProducts, listMarketplaceFilterOptions, listMarketplaceCategories, getMarketplaceProduct, getMarketplaceSearchSuggestions, searchMarketplaceProductsByImage, getCategoryHubSummary } from "../controllers/catalog.controller";
import {
  listPromotionalBanners,
  adminListPromotionalBanners,
  adminCreatePromotionalBanner,
  adminUpdatePromotionalBanner,
  adminDeletePromotionalBanner,
  adminReorderPromotionalBanners,
} from "../controllers/banner.controller";
import { listBuyerProductFavorites, saveBuyerProductFavorite, removeBuyerProductFavorite } from "../controllers/product-favorite.controller";
import { createCatalogItemReview } from "../controllers/catalog-review.controller";
import { createCertification, listMyCertifications, updateCertification, deleteCertification } from "../controllers/certification.controller";
import {
  adminVerification, archiveVerificationOrganization, restoreVerificationOrganization,
  createPurchaseOrder, createRfq, deleteRfq, getPurchaseOrderDetails,
  getRfqDetails, inviteSupplier, listAdminOrganizations, listMyRfqs, listPurchaseOrders,
  submitQuote, supplierSearch, updateOrderStatus, upsertSupplierProfile,
  getOrganizationProfile, updateOrganizationProfile, updateQuotationStatus, reviseSupplierQuotation,
  listBusinessMedia, createBusinessMedia, deleteBusinessMedia, getPublicSupplierProfile,
  requestDeliveryAddress, submitDeliveryAddress
} from "../controllers/marketplace.controller";
const router = Router();

// Public / optional auth routes for supplier discovery
router.get("/suppliers", optionalAuthenticate, supplierSearch);
router.get("/suppliers/:organizationId/profile", optionalAuthenticate, getPublicSupplierProfile);
router.get("/trendy-collections", listPublicTrendyCollections);
router.get("/reels/feed", optionalAuthenticate, listSupplierReelFeed);
router.post("/reels/:reelId/events", authenticate, requireRole("BUYER"), trackSupplierReelEvent);
router.get("/marketplace-categories", listMarketplaceCategories);
router.get("/category-hub", getCategoryHubSummary);
router.get("/promotional-banners", listPromotionalBanners);
router.get("/products/filters", listMarketplaceFilterOptions);
router.get("/products/search-suggestions", getMarketplaceSearchSuggestions);
router.post("/products/image-search", optionalAuthenticate, searchMarketplaceProductsByImage);
router.get("/products", listMarketplaceProducts);
router.get("/products/:productId", getMarketplaceProduct);

// Protected routes below
router.use(authenticate);
router.get("/cart", getBuyerCart);
router.post("/cart/items", addBuyerCartItem);
router.patch("/cart/items/:cartItemId", updateBuyerCartItem);
router.delete("/cart/items/:cartItemId", removeBuyerCartItem);
router.delete("/cart", clearBuyerCart);
router.post("/cart/submit-rfq", submitCartAsRfq);
router.post("/products/:productId/reviews", requireRole("BUYER"), createCatalogItemReview);
router.get("/product-favorites", requireRole("BUYER"), listBuyerProductFavorites);
router.put("/product-favorites/:productId", requireRole("BUYER"), saveBuyerProductFavorite);
router.delete("/product-favorites/:productId", requireRole("BUYER"), removeBuyerProductFavorite);
router.get("/trendy-collections/mine", requireRole("SUPPLIER"), getMyTrendyCollection);
router.put("/trendy-collections/mine", requireRole("SUPPLIER"), upsertMyTrendyCollection);
router.delete("/trendy-collections/mine", requireRole("SUPPLIER"), deleteMyTrendyCollection);
router.get("/supplier/reels", requireRole("SUPPLIER"), listMySupplierReels);
router.post("/supplier/reels", requireRole("SUPPLIER"), createSupplierReel);
router.patch("/supplier/reels/:reelId", requireRole("SUPPLIER"), updateSupplierReel);
router.delete("/supplier/reels/:reelId", requireRole("SUPPLIER"), deleteSupplierReel);
router.put("/supplier-profile", upsertSupplierProfile);
router.get("/catalog-items", listMyCatalogItems);
router.post("/catalog-items", createCatalogItem);
router.patch("/catalog-items/:itemId", updateCatalogItem);
router.delete("/catalog-items/:itemId", deleteCatalogItem);
router.get("/certifications", listMyCertifications);
router.get("/supplier-testimonials", listSupplierTestimonials);
router.post("/supplier-testimonials", createSupplierTestimonial);
router.patch("/supplier-testimonials/:testimonialId", updateSupplierTestimonial);
router.delete("/supplier-testimonials/:testimonialId", deleteSupplierTestimonial);
router.post("/certifications", createCertification);
router.patch("/certifications/:certificationId", updateCertification);
router.delete("/certifications/:certificationId", deleteCertification);
router.get("/organization-profile", getOrganizationProfile);
router.put("/organization-profile", updateOrganizationProfile);
router.get("/business-gallery", listBusinessMedia);
router.post("/business-gallery", createBusinessMedia);
router.delete("/business-gallery/:mediaId", deleteBusinessMedia);
router.post("/rfqs", createRfq);
router.get("/rfqs", listMyRfqs);
router.get("/rfqs/:rfqId", getRfqDetails);
router.delete("/rfqs/:rfqId", deleteRfq);
router.post("/rfqs/:rfqId/invitations", inviteSupplier);
router.post("/quotations", submitQuote);
router.put("/quotations/:quotationId", reviseSupplierQuotation);
router.patch("/quotations/:quotationId/status", updateQuotationStatus);
router.get("/purchase-orders", listPurchaseOrders);
router.get("/purchase-orders/:orderId", getPurchaseOrderDetails);
router.post("/purchase-orders", createPurchaseOrder);
router.patch("/purchase-orders/:orderId/status", updateOrderStatus);
router.post("/purchase-orders/:orderId/delivery-address/request", requestDeliveryAddress);
router.put("/purchase-orders/:orderId/delivery-address", submitDeliveryAddress);
router.get("/admin/organizations", requireRole("ADMIN"), listAdminOrganizations);
router.patch("/admin/organizations/:organizationId/verification", requireRole("ADMIN"), adminVerification);
router.patch("/admin/organizations/:organizationId/verification-archive", requireRole("ADMIN"), archiveVerificationOrganization);
router.patch("/admin/organizations/:organizationId/verification-restore", requireRole("ADMIN"), restoreVerificationOrganization);
router.get("/admin/promotional-banners", requireRole("ADMIN"), adminListPromotionalBanners);
router.post("/admin/promotional-banners", requireRole("ADMIN"), adminCreatePromotionalBanner);
router.patch("/admin/promotional-banners/reorder", requireRole("ADMIN"), adminReorderPromotionalBanners);
router.patch("/admin/promotional-banners/:bannerId", requireRole("ADMIN"), adminUpdatePromotionalBanner);
router.delete("/admin/promotional-banners/:bannerId", requireRole("ADMIN"), adminDeletePromotionalBanner);
export default router;