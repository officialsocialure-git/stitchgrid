import { ImageSourcePropType } from 'react-native';

/**
 * Static Metro-compatible asset map for all 44 Buyer Homepage categories
 * inside `mobile-app/assets/image/categories/`.
 */
export const MARKETPLACE_CATEGORY_IMAGES: Record<string, ImageSourcePropType> = {
  // Row 1: Supplier & Sourcing Categories (20)
  'all-categories': require('../../assets/image/categories/all-categories.png'),
  garments: require('../../assets/image/categories/garments.png'),
  fabrics: require('../../assets/image/categories/fabrics.png'),
  trims: require('../../assets/image/categories/trims.png'),
  sampling: require('../../assets/image/categories/sampling.png'),
  printing: require('../../assets/image/categories/printing.png'),
  embroidery: require('../../assets/image/categories/embroidery.png'),
  'labels-and-tags': require('../../assets/image/categories/labels-and-tags.png'),
  'buttons-and-zippers': require('../../assets/image/categories/buttons-and-zippers.png'),
  'laces-and-ribbons': require('../../assets/image/categories/laces-and-ribbons.png'),
  packaging: require('../../assets/image/categories/packaging.png'),
  'textile-accessories': require('../../assets/image/categories/textile-accessories.png'),
  denim: require('../../assets/image/categories/denim.png'),
  'knitted-fabrics': require('../../assets/image/categories/knitted-fabrics.png'),
  'woven-fabrics': require('../../assets/image/categories/woven-fabrics.png'),
  'leather-and-synthetic': require('../../assets/image/categories/leather-and-synthetic.png'),
  'home-textiles': require('../../assets/image/categories/home-textiles.png'),
  'sustainable-materials': require('../../assets/image/categories/sustainable-materials.png'),
  'textile-machinery': require('../../assets/image/categories/textile-machinery.png'),
  'washing-and-finishing': require('../../assets/image/categories/washing-and-finishing.png'),

  // Row 2: Product & Garment Categories (24)
  'mens-wear': require('../../assets/image/categories/mens-wear.png'),
  'womens-wear': require('../../assets/image/categories/womens-wear.png'),
  'kids-wear': require('../../assets/image/categories/kids-wear.png'),
  't-shirts': require('../../assets/image/categories/t-shirts.png'),
  shirts: require('../../assets/image/categories/shirts.png'),
  'hoodies-and-sweatshirts': require('../../assets/image/categories/hoodies-and-sweatshirts.png'),
  'jackets-and-coats': require('../../assets/image/categories/jackets-and-coats.png'),
  'jeans-and-denim-wear': require('../../assets/image/categories/jeans-and-denim-wear.png'),
  'dresses-and-kurtis': require('../../assets/image/categories/dresses-and-kurtis.png'),
  'sportswear-and-activewear': require('../../assets/image/categories/sportswear-and-activewear.png'),
  'uniforms-and-workwear': require('../../assets/image/categories/uniforms-and-workwear.png'),
  'innerwear-and-loungewear': require('../../assets/image/categories/innerwear-and-loungewear.png'),
  'ethnic-wear': require('../../assets/image/categories/ethnic-wear.png'),
  'casual-wear': require('../../assets/image/categories/casual-wear.png'),
  'formal-wear': require('../../assets/image/categories/formal-wear.png'),
  'winter-wear': require('../../assets/image/categories/winter-wear.png'),
  nightwear: require('../../assets/image/categories/nightwear.png'),
  'baby-clothing': require('../../assets/image/categories/baby-clothing.png'),
  'bags-and-backpacks': require('../../assets/image/categories/bags-and-backpacks.png'),
  'caps-and-hats': require('../../assets/image/categories/caps-and-hats.png'),
  socks: require('../../assets/image/categories/socks.png'),
  'scarves-and-stoles': require('../../assets/image/categories/scarves-and-stoles.png'),
  'towels-and-bath-linen': require('../../assets/image/categories/towels-and-bath-linen.png'),
  'bedsheets-and-home-furnishing': require('../../assets/image/categories/bedsheets-and-home-furnishing.png'),
};

export function getMarketplaceCategoryImage(slug: string, imageRef?: string): ImageSourcePropType | null {
  if (MARKETPLACE_CATEGORY_IMAGES[slug]) {
    return MARKETPLACE_CATEGORY_IMAGES[slug];
  }
  if (imageRef) {
    const filename = imageRef.split('/').pop()?.replace(/\.png$/i, '');
    if (filename && MARKETPLACE_CATEGORY_IMAGES[filename]) {
      return MARKETPLACE_CATEGORY_IMAGES[filename];
    }
  }
  return null;
}
