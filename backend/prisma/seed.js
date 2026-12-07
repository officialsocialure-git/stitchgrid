const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const MARKETPLACE_CATEGORIES = [
  // Row 1: Supplier & Sourcing Categories (1-20)
  { name: 'All Categories', slug: 'all-categories', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/all-categories.png', displayOrder: 1, isActive: true, filterType: 'ALL', filterValue: null },
  { name: 'Garments', slug: 'garments', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/garments.png', displayOrder: 2, isActive: true, filterType: 'BUSINESS_CATEGORY', filterValue: 'Garments' },
  { name: 'Fabrics', slug: 'fabrics', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/fabrics.png', displayOrder: 3, isActive: true, filterType: 'BUSINESS_CATEGORY', filterValue: 'Fabrics' },
  { name: 'Trims', slug: 'trims', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/trims.png', displayOrder: 4, isActive: true, filterType: 'BUSINESS_CATEGORY', filterValue: 'Trims' },
  { name: 'Sampling', slug: 'sampling', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/sampling.png', displayOrder: 5, isActive: true, filterType: 'BUSINESS_CATEGORY', filterValue: 'Sampling' },
  { name: 'Printing', slug: 'printing', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/printing.png', displayOrder: 6, isActive: true, filterType: 'KEYWORD', filterValue: 'Printing' },
  { name: 'Embroidery', slug: 'embroidery', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/embroidery.png', displayOrder: 7, isActive: true, filterType: 'KEYWORD', filterValue: 'Embroidery' },
  { name: 'Labels & Tags', slug: 'labels-and-tags', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/labels-and-tags.png', displayOrder: 8, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Labels & Tags' },
  { name: 'Buttons & Zippers', slug: 'buttons-and-zippers', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/buttons-and-zippers.png', displayOrder: 9, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Buttons & Zippers' },
  { name: 'Laces & Ribbons', slug: 'laces-and-ribbons', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/laces-and-ribbons.png', displayOrder: 10, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Laces & Ribbons' },
  { name: 'Packaging', slug: 'packaging', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/packaging.png', displayOrder: 11, isActive: true, filterType: 'KEYWORD', filterValue: 'Packaging' },
  { name: 'Textile Accessories', slug: 'textile-accessories', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/textile-accessories.png', displayOrder: 12, isActive: true, filterType: 'BUSINESS_CATEGORY', filterValue: 'Trims' },
  { name: 'Denim', slug: 'denim', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/denim.png', displayOrder: 13, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Denim' },
  { name: 'Knitted Fabrics', slug: 'knitted-fabrics', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/knitted-fabrics.png', displayOrder: 14, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Knitted' },
  { name: 'Woven Fabrics', slug: 'woven-fabrics', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/woven-fabrics.png', displayOrder: 15, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Woven' },
  { name: 'Leather & Synthetic', slug: 'leather-and-synthetic', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/leather-and-synthetic.png', displayOrder: 16, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Leather & Synthetic' },
  { name: 'Home Textiles', slug: 'home-textiles', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/home-textiles.png', displayOrder: 17, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Home Textiles' },
  { name: 'Sustainable Materials', slug: 'sustainable-materials', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/sustainable-materials.png', displayOrder: 18, isActive: true, filterType: 'KEYWORD', filterValue: 'Sustainable' },
  { name: 'Textile Machinery', slug: 'textile-machinery', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/textile-machinery.png', displayOrder: 19, isActive: true, filterType: 'KEYWORD', filterValue: 'Machinery' },
  { name: 'Washing & Finishing', slug: 'washing-and-finishing', categoryGroup: 'SUPPLIER_SOURCING', imageRef: 'assets/image/categories/washing-and-finishing.png', displayOrder: 20, isActive: true, filterType: 'KEYWORD', filterValue: 'Washing' },

  // Row 2: Product & Garment Categories (1-24)
  { name: "Men's Wear", slug: 'mens-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/mens-wear.png', displayOrder: 1, isActive: true, filterType: 'GENDER', filterValue: 'Men' },
  { name: "Women's Wear", slug: 'womens-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/womens-wear.png', displayOrder: 2, isActive: true, filterType: 'GENDER', filterValue: 'Women' },
  { name: 'Kids Wear', slug: 'kids-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/kids-wear.png', displayOrder: 3, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Kidswear' },
  { name: 'T-Shirts', slug: 't-shirts', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/t-shirts.png', displayOrder: 4, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'T-Shirts' },
  { name: 'Shirts', slug: 'shirts', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/shirts.png', displayOrder: 5, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Shirts' },
  { name: 'Hoodies & Sweatshirts', slug: 'hoodies-and-sweatshirts', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/hoodies-and-sweatshirts.png', displayOrder: 6, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Hoodies & Sweatshirts' },
  { name: 'Jackets & Coats', slug: 'jackets-and-coats', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/jackets-and-coats.png', displayOrder: 7, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Jackets' },
  { name: 'Jeans & Denim Wear', slug: 'jeans-and-denim-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/jeans-and-denim-wear.png', displayOrder: 8, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Denim & Jeans' },
  { name: 'Dresses & Kurtis', slug: 'dresses-and-kurtis', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/dresses-and-kurtis.png', displayOrder: 9, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Dresses & Kurtis' },
  { name: 'Sportswear & Activewear', slug: 'sportswear-and-activewear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/sportswear-and-activewear.png', displayOrder: 10, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Activewear' },
  { name: 'Uniforms & Workwear', slug: 'uniforms-and-workwear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/uniforms-and-workwear.png', displayOrder: 11, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Uniforms' },
  { name: 'Innerwear & Loungewear', slug: 'innerwear-and-loungewear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/innerwear-and-loungewear.png', displayOrder: 12, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Innerwear' },
  { name: 'Ethnic Wear', slug: 'ethnic-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/ethnic-wear.png', displayOrder: 13, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Ethnic Wear' },
  { name: 'Casual Wear', slug: 'casual-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/casual-wear.png', displayOrder: 14, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Casual Wear' },
  { name: 'Formal Wear', slug: 'formal-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/formal-wear.png', displayOrder: 15, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Formal Wear' },
  { name: 'Winter Wear', slug: 'winter-wear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/winter-wear.png', displayOrder: 16, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Winter Wear' },
  { name: 'Nightwear', slug: 'nightwear', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/nightwear.png', displayOrder: 17, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Nightwear' },
  { name: 'Baby Clothing', slug: 'baby-clothing', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/baby-clothing.png', displayOrder: 18, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Baby Clothing' },
  { name: 'Bags & Backpacks', slug: 'bags-and-backpacks', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/bags-and-backpacks.png', displayOrder: 19, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Bags & Backpacks' },
  { name: 'Caps & Hats', slug: 'caps-and-hats', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/caps-and-hats.png', displayOrder: 20, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Caps & Hats' },
  { name: 'Socks', slug: 'socks', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/socks.png', displayOrder: 21, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Socks' },
  { name: 'Scarves & Stoles', slug: 'scarves-and-stoles', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/scarves-and-stoles.png', displayOrder: 22, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Scarves & Stoles' },
  { name: 'Towels & Bath Linen', slug: 'towels-and-bath-linen', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/towels-and-bath-linen.png', displayOrder: 23, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Towels & Bath Linen' },
  { name: 'Bedsheets & Home Furnishing', slug: 'bedsheets-and-home-furnishing', categoryGroup: 'PRODUCT_GARMENT', imageRef: 'assets/image/categories/bedsheets-and-home-furnishing.png', displayOrder: 24, isActive: true, filterType: 'SUBCATEGORY', filterValue: 'Bedsheets & Home Furnishing' },
];

async function main() {
  for (const item of MARKETPLACE_CATEGORIES) {
    await prisma.marketplaceCategory.upsert({
      where: { slug: item.slug },
      update: {
        name: item.name,
        categoryGroup: item.categoryGroup,
        imageRef: item.imageRef,
        displayOrder: item.displayOrder,
        isActive: item.isActive,
        filterType: item.filterType,
        filterValue: item.filterValue,
      },
      create: item,
    });
  }
  console.log(`Seeded ${MARKETPLACE_CATEGORIES.length} marketplace categories.`);

  const PROMOTIONAL_BANNERS = [
    {
      slug: 'fabric-to-fashion',
      title: 'From Fabric to Fashion',
      subtitle: 'Source, Design & Manufacture',
      ctaLabel: 'Explore Now',
      ctaDestination: '/buyer/products',
      ctaParams: { categorySlug: 'fabrics', category: 'Fabrics', campaign: 'fabric-to-fashion' },
      assetRef: 'assets/image/banners/fabric-to-fashion',
      imageUrl: null,
      displayOrder: 1,
      isActive: true,
      animationType: 'FABRIC_TO_FASHION',
    },
    {
      slug: 'floating-products',
      title: 'Trending Sourcing Products',
      subtitle: 'Garments • Fabrics • Trims',
      ctaLabel: 'Explore Now',
      ctaDestination: '/buyer/products',
      ctaParams: { sort: 'POPULAR', campaign: 'trending-sourcing' },
      assetRef: 'assets/image/banners/floating-products',
      imageUrl: null,
      displayOrder: 2,
      isActive: true,
      animationType: 'FLOATING_PRODUCTS',
    },
    {
      slug: 'new-collection',
      title: 'Discover New Collections',
      subtitle: 'New Season Garment Lineup',
      ctaLabel: 'Explore Collection',
      ctaDestination: '/buyer/products',
      ctaParams: { sort: 'NEWEST', categorySlug: 'garments', category: 'Garments', collection: 'new-season' },
      assetRef: 'assets/image/banners/new-collection',
      imageUrl: null,
      displayOrder: 3,
      isActive: true,
      animationType: 'SLIDING_COLLECTION',
    },
    {
      slug: 'manufacturing',
      title: 'The Power of Manufacturing',
      subtitle: 'From Sampling to Bulk Production',
      ctaLabel: 'Explore Now',
      ctaDestination: '/buyer/products',
      ctaParams: { sort: 'RECOMMENDED', categorySlug: 'all-categories', campaign: 'manufacturing-power' },
      assetRef: 'assets/image/banners/manufacturing',
      imageUrl: null,
      displayOrder: 4,
      isActive: true,
      animationType: 'STITCHING_MANUFACTURING',
    },
    {
      slug: 'trending-products',
      title: 'Explore Trending Products',
      subtitle: 'Discover, Source, Customize & Manufacture',
      ctaLabel: 'Discover Now',
      ctaDestination: '/buyer/products',
      ctaParams: { sort: 'POPULAR', categorySlug: 'all-categories', campaign: 'trending-products' },
      assetRef: 'assets/image/banners/trending-products',
      imageUrl: null,
      displayOrder: 5,
      isActive: true,
      animationType: 'CARDS_3D_SHOWCASE',
    },
  ];

  for (const banner of PROMOTIONAL_BANNERS) {
    await prisma.promotionalBanner.upsert({
      where: { slug: banner.slug },
      update: {
        title: banner.title,
        subtitle: banner.subtitle,
        ctaLabel: banner.ctaLabel,
        ctaDestination: banner.ctaDestination,
        ctaParams: banner.ctaParams,
        assetRef: banner.assetRef,
        imageUrl: banner.imageUrl,
        displayOrder: banner.displayOrder,
        isActive: banner.isActive,
        animationType: banner.animationType,
      },
      create: banner,
    });
  }
  console.log(`Seeded ${PROMOTIONAL_BANNERS.length} promotional banners.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
