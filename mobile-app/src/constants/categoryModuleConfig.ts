import { ImageSourcePropType } from 'react-native';

export type CategoryScreenKey =
  | 'all-categories'
  | 'garments'
  | 'fabrics'
  | 'trims'
  | 'sampling'
  | 'manufacturing'
  | 'mens-wear'
  | 'womens-wear'
  | 'kids-wear'
  | 'unisex'
  | 'more';

export type CategoryActionTarget =
  | { type: 'products'; params: Record<string, string>; label: string }
  | { type: 'tab'; tab: CategoryScreenKey }
  | { type: 'rfq'; category: string; productName: string }
  | { type: 'service_modal'; title: string; subtitle: string; searchTerm: string; businessCategory?: string };

export interface CategoryTileItem {
  id: string;
  label: string;
  image?: ImageSourcePropType;
  icon?: string;
  subtitle?: string;
  action: CategoryActionTarget;
}

export interface CategorySectionBlock {
  title: string;
  layout: 'grid3' | 'grid4' | 'segment2x2' | 'iconRow4' | 'infoRow4';
  items: CategoryTileItem[];
}

export interface CategoryScreenConfig {
  key: CategoryScreenKey;
  sidebarLabel: string;
  headerTitle: string;
  showBackArrow: boolean;
  sidebarIcon?: string;
  sidebarImage?: ImageSourcePropType;
  countCategoryKey?: 'Garments' | 'Fabrics' | 'Trims' | 'Sampling';
  banner: {
    title: string;
    subtitle: string;
    ctaLabel: string;
    image: ImageSourcePropType;
    action: CategoryActionTarget;
  };
  sections: CategorySectionBlock[];
}

export const CATEGORY_MODULE_SCREENS: CategoryScreenConfig[] = [
  // 1. All Categories ("For You" in sidebar)
  {
    key: 'all-categories',
    sidebarLabel: 'For You',
    headerTitle: 'All Categories',
    showBackArrow: false,
    sidebarIcon: 'shopping-outline',
    banner: {
      title: 'Source Fabric to\nFinished Garments',
      subtitle: 'Design • Sample • Produce at Scale',
      ctaLabel: 'Explore Now',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486960/stitchgrid/static/mobile/mobile/image/categories/banners/all-categories-banner.jpg" },
      action: { type: 'products', label: 'All Categories', params: { categorySlug: 'all-categories' } },
    },
    sections: [
      {
        title: 'Popular Categories',
        layout: 'grid3',
        items: [
          {
            id: 'pop-shirts',
            label: 'Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg" },
            action: { type: 'products', label: 'Shirts', params: { categorySlug: 'shirts', businessCategory: 'Garments', category: 'Shirts' } },
          },
          {
            id: 'pop-hoodies',
            label: 'Hoodies',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486852/stitchgrid/static/frontend/frontend/categories/garments/hoodies.jpg" },
            action: { type: 'products', label: 'Hoodies', params: { categorySlug: 'hoodies-and-sweatshirts', businessCategory: 'Garments', category: 'Hoodies' } },
          },
          {
            id: 'pop-fabrics',
            label: 'Fabrics',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486801/stitchgrid/static/frontend/frontend/categories/fabrics.png" },
            action: { type: 'products', label: 'Fabrics', params: { categorySlug: 'fabrics', businessCategory: 'Fabrics', category: 'Fabrics' } },
          },
          {
            id: 'pop-trims',
            label: 'Trims',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486900/stitchgrid/static/frontend/frontend/categories/trims/zippers.jpg" },
            action: { type: 'products', label: 'Trims', params: { categorySlug: 'trims', businessCategory: 'Trims', category: 'Trims' } },
          },
          {
            id: 'pop-sampling',
            label: 'Sampling',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486820/stitchgrid/static/frontend/frontend/categories/sampling.png" },
            action: { type: 'tab', tab: 'sampling' },
          },
          {
            id: 'pop-manufacturing',
            label: 'Manufacturing',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486877/stitchgrid/static/frontend/frontend/categories/manufacturing/stitching.jpg" },
            action: { type: 'tab', tab: 'manufacturing' },
          },
        ],
      },
      {
        title: 'Shop by Segment',
        layout: 'segment2x2',
        items: [
          {
            id: 'seg-men',
            label: "Men's Wear",
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486886/stitchgrid/static/frontend/frontend/categories/more/segment-men.jpg" },
            action: { type: 'tab', tab: 'mens-wear' },
          },
          {
            id: 'seg-women',
            label: "Women's Wear",
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486889/stitchgrid/static/frontend/frontend/categories/more/segment-women.jpg" },
            action: { type: 'tab', tab: 'womens-wear' },
          },
          {
            id: 'seg-kids',
            label: 'Kids Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486885/stitchgrid/static/frontend/frontend/categories/more/segment-kids.jpg" },
            action: { type: 'tab', tab: 'kids-wear' },
          },
          {
            id: 'seg-unisex',
            label: 'Unisex',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486887/stitchgrid/static/frontend/frontend/categories/more/segment-unisex.jpg" },
            action: { type: 'tab', tab: 'unisex' },
          },
        ],
      },
    ],
  },

  // 2. Garments
  {
    key: 'garments',
    sidebarLabel: 'Garments',
    headerTitle: 'Garments',
    showBackArrow: true,
    sidebarImage: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486803/stitchgrid/static/frontend/frontend/categories/garments.png" },
    countCategoryKey: 'Garments',
    banner: {
      title: 'Wide Range of\nGarments',
      subtitle: 'T-Shirts • Shirts • Hoodies • Jackets',
      ctaLabel: 'Explore Garments',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486837/stitchgrid/static/frontend/frontend/categories/banners/garments-banner.jpg" },
      action: { type: 'products', label: 'Garments', params: { categorySlug: 'garments', businessCategory: 'Garments', category: 'Garments' } },
    },
    sections: [
      {
        title: 'Shop by Garment Type',
        layout: 'grid4',
        items: [
          {
            id: 'g-tshirts',
            label: 'T-Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg" },
            action: { type: 'products', label: 'T-Shirts', params: { categorySlug: 't-shirts', businessCategory: 'Garments', category: 'T-Shirts' } },
          },
          {
            id: 'g-shirts',
            label: 'Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg" },
            action: { type: 'products', label: 'Shirts', params: { categorySlug: 'shirts', businessCategory: 'Garments', category: 'Shirts' } },
          },
          {
            id: 'g-hoodies',
            label: 'Hoodies',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486852/stitchgrid/static/frontend/frontend/categories/garments/hoodies.jpg" },
            action: { type: 'products', label: 'Hoodies', params: { categorySlug: 'hoodies-and-sweatshirts', businessCategory: 'Garments', category: 'Hoodies' } },
          },
          {
            id: 'g-polo',
            label: 'Polo Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486855/stitchgrid/static/frontend/frontend/categories/garments/polo-shirts.jpg" },
            action: { type: 'products', label: 'Polo Shirts', params: { businessCategory: 'Garments', category: 'Polo Shirts' } },
          },
          {
            id: 'g-sweatshirts',
            label: 'Sweatshirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486861/stitchgrid/static/frontend/frontend/categories/garments/sweatshirts.jpg" },
            action: { type: 'products', label: 'Sweatshirts', params: { businessCategory: 'Garments', category: 'Sweatshirts' } },
          },
          {
            id: 'g-jackets',
            label: 'Jackets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg" },
            action: { type: 'products', label: 'Jackets', params: { categorySlug: 'jackets-and-coats', businessCategory: 'Garments', category: 'Jackets' } },
          },
          {
            id: 'g-blazers',
            label: 'Blazers',
            icon: 'coat-rack',
            action: { type: 'products', label: 'Blazers', params: { businessCategory: 'Garments', category: 'Blazers' } },
          },
          {
            id: 'g-jeans',
            label: 'Jeans',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png" },
            action: { type: 'products', label: 'Jeans', params: { categorySlug: 'jeans-and-denim-wear', businessCategory: 'Garments', category: 'Jeans' } },
          },
          {
            id: 'g-trousers',
            label: 'Trousers',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486863/stitchgrid/static/frontend/frontend/categories/garments/trousers.png" },
            action: { type: 'products', label: 'Trousers', params: { businessCategory: 'Garments', category: 'Trousers' } },
          },
          {
            id: 'g-dresses',
            label: 'Dresses & Kurtis',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486798/stitchgrid/static/frontend/frontend/categories/dresses-and-kurtis.png" },
            action: { type: 'products', label: 'Dresses & Kurtis', params: { categorySlug: 'dresses-and-kurtis', businessCategory: 'Garments', category: 'Dresses' } },
          },
          {
            id: 'g-uniforms',
            label: 'Uniforms',
            icon: 'badge-account-outline',
            action: { type: 'products', label: 'Uniforms', params: { categorySlug: 'uniforms-and-workwear', businessCategory: 'Garments', category: 'Uniforms' } },
          },
        ],
      },
      {
        title: 'Explore More',
        layout: 'iconRow4',
        items: [
          {
            id: 'gm-new',
            label: 'New Arrivals',
            icon: 'star-four-points-outline',
            action: { type: 'products', label: 'New Arrivals', params: { businessCategory: 'Garments', sort: 'NEWEST' } },
          },
          {
            id: 'gm-best',
            label: 'Best Sellers',
            icon: 'fire',
            action: { type: 'products', label: 'Best Sellers', params: { businessCategory: 'Garments', sort: 'POPULAR' } },
          },
          {
            id: 'gm-custom',
            label: 'Custom Garments',
            icon: 'pencil-ruler',
            action: { type: 'products', label: 'Custom Garments', params: { businessCategory: 'Garments', customization: 'true' } },
          },
          {
            id: 'gm-bulk',
            label: 'Bulk Orders',
            icon: 'cube-outline',
            action: { type: 'products', label: 'Bulk Garments', params: { businessCategory: 'Garments', hasPriceTiers: 'true', sort: 'POPULAR' } },
          },
        ],
      },
    ],
  },

  // 3. Fabrics
  {
    key: 'fabrics',
    sidebarLabel: 'Fabrics',
    headerTitle: 'Fabrics',
    showBackArrow: true,
    sidebarImage: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486801/stitchgrid/static/frontend/frontend/categories/fabrics.png" },
    countCategoryKey: 'Fabrics',
    banner: {
      title: 'Sourcing High-Quality\nFabrics',
      subtitle: 'Cotton • Denim • Knit • Woven • Sustainable',
      ctaLabel: 'Explore Fabrics',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486961/stitchgrid/static/mobile/mobile/image/categories/banners/fabrics-banner.jpg" },
      action: { type: 'products', label: 'Fabrics', params: { categorySlug: 'fabrics', businessCategory: 'Fabrics', category: 'Fabrics' } },
    },
    sections: [
      {
        title: 'Shop by Fabric Type',
        layout: 'grid4',
        items: [
          {
            id: 'f-cotton',
            label: 'Cotton',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486838/stitchgrid/static/frontend/frontend/categories/fabrics/cotton.jpg" },
            action: { type: 'products', label: 'Cotton Fabric', params: { businessCategory: 'Fabrics', category: 'Cotton' } },
          },
          {
            id: 'f-denim',
            label: 'Denim',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486839/stitchgrid/static/frontend/frontend/categories/fabrics/denim.jpg" },
            action: { type: 'products', label: 'Denim Fabric', params: { categorySlug: 'denim', businessCategory: 'Fabrics', category: 'Denim' } },
          },
          {
            id: 'f-linen',
            label: 'Linen',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486842/stitchgrid/static/frontend/frontend/categories/fabrics/linen.jpg" },
            action: { type: 'products', label: 'Linen Fabric', params: { businessCategory: 'Fabrics', category: 'Linen' } },
          },
          {
            id: 'f-polyester',
            label: 'Polyester',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486845/stitchgrid/static/frontend/frontend/categories/fabrics/polyester.jpg" },
            action: { type: 'products', label: 'Polyester Fabric', params: { businessCategory: 'Fabrics', category: 'Polyester' } },
          },
          {
            id: 'f-viscose',
            label: 'Viscose',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486848/stitchgrid/static/frontend/frontend/categories/fabrics/viscose.jpg" },
            action: { type: 'products', label: 'Viscose Fabric', params: { businessCategory: 'Fabrics', category: 'Viscose' } },
          },
          {
            id: 'f-rayon',
            label: 'Rayon',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486846/stitchgrid/static/frontend/frontend/categories/fabrics/rayon.jpg" },
            action: { type: 'products', label: 'Rayon Fabric', params: { businessCategory: 'Fabrics', category: 'Rayon' } },
          },
          {
            id: 'f-knitted',
            label: 'Knitted',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486841/stitchgrid/static/frontend/frontend/categories/fabrics/knitted.jpg" },
            action: { type: 'products', label: 'Knitted Fabrics', params: { categorySlug: 'knitted-fabrics', businessCategory: 'Fabrics', category: 'Knitted' } },
          },
          {
            id: 'f-fleece',
            label: 'Fleece',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486840/stitchgrid/static/frontend/frontend/categories/fabrics/fleece.jpg" },
            action: { type: 'products', label: 'Fleece Fabric', params: { businessCategory: 'Fabrics', category: 'Fleece' } },
          },
          {
            id: 'f-silk',
            label: 'Silk',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486847/stitchgrid/static/frontend/frontend/categories/fabrics/silk.png" },
            action: { type: 'products', label: 'Silk Fabric', params: { businessCategory: 'Fabrics', category: 'Silk' } },
          },
          {
            id: 'f-wool',
            label: 'Wool',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486849/stitchgrid/static/frontend/frontend/categories/fabrics/wool.png" },
            action: { type: 'products', label: 'Wool Fabric', params: { businessCategory: 'Fabrics', category: 'Wool' } },
          },
          {
            id: 'f-nylon',
            label: 'Nylon',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486843/stitchgrid/static/frontend/frontend/categories/fabrics/nylon.png" },
            action: { type: 'products', label: 'Nylon Fabric', params: { businessCategory: 'Fabrics', category: 'Nylon' } },
          },
          {
            id: 'f-woven',
            label: 'Woven',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486850/stitchgrid/static/frontend/frontend/categories/fabrics/woven.png" },
            action: { type: 'products', label: 'Woven Fabrics', params: { categorySlug: 'woven-fabrics', businessCategory: 'Fabrics', category: 'Woven' } },
          },
        ],
      },
      {
        title: 'Browse by Use',
        layout: 'iconRow4',
        items: [
          {
            id: 'fu-apparel',
            label: 'Apparel Fabrics',
            icon: 'tshirt-crew-outline',
            action: { type: 'products', label: 'Apparel Fabrics', params: { categorySlug: 'woven-fabrics', businessCategory: 'Fabrics', category: 'Woven' } },
          },
          {
            id: 'fu-activewear',
            label: 'Activewear Fabrics',
            icon: 'run-fast',
            action: { type: 'products', label: 'Activewear Fabrics', params: { categorySlug: 'knitted-fabrics', businessCategory: 'Fabrics', category: 'Knitted' } },
          },
          {
            id: 'fu-innerwear',
            label: 'Innerwear Fabrics',
            icon: 'lingerie',
            action: { type: 'products', label: 'Innerwear Fabrics', params: { businessCategory: 'Fabrics', category: 'Cotton' } },
          },
          {
            id: 'fu-home',
            label: 'Home Textiles',
            icon: 'bed-queen-outline',
            action: { type: 'products', label: 'Home Textiles', params: { categorySlug: 'home-textiles', category: 'Home Textiles' } },
          },
        ],
      },
    ],
  },

  // 4. Trims & Accessories
  {
    key: 'trims',
    sidebarLabel: 'Trims &\nAccessories',
    headerTitle: 'Trims & Accessories',
    showBackArrow: true,
    sidebarImage: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486831/stitchgrid/static/frontend/frontend/categories/trims.png" },
    countCategoryKey: 'Trims',
    banner: {
      title: 'Complete Range of\nTrims & Accessories',
      subtitle: 'Zippers • Buttons • Labels • Elastic & More',
      ctaLabel: 'Explore Trims',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486967/stitchgrid/static/mobile/mobile/image/categories/banners/trims-banner.jpg" },
      action: { type: 'products', label: 'Trims', params: { categorySlug: 'trims', businessCategory: 'Trims', category: 'Trims' } },
    },
    sections: [
      {
        title: 'Shop by Trim Type',
        layout: 'grid4',
        items: [
          {
            id: 't-zippers',
            label: 'Zippers',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486900/stitchgrid/static/frontend/frontend/categories/trims/zippers.jpg" },
            action: { type: 'products', label: 'Zippers', params: { businessCategory: 'Trims', category: 'Zippers' } },
          },
          {
            id: 't-buttons',
            label: 'Buttons',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486890/stitchgrid/static/frontend/frontend/categories/trims/buttons.jpg" },
            action: { type: 'products', label: 'Buttons', params: { businessCategory: 'Trims', category: 'Buttons' } },
          },
          {
            id: 't-labels',
            label: 'Labels',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486876/stitchgrid/static/frontend/frontend/categories/manufacturing/private-label.jpg" },
            action: { type: 'products', label: 'Labels', params: { categorySlug: 'labels-and-tags', businessCategory: 'Trims', category: 'Labels' } },
          },
          {
            id: 't-elastic',
            label: 'Elastic',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486893/stitchgrid/static/frontend/frontend/categories/trims/elastic.jpg" },
            action: { type: 'products', label: 'Elastic Bands', params: { businessCategory: 'Trims', category: 'Elastic' } },
          },
          {
            id: 't-lace',
            label: 'Lace',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486896/stitchgrid/static/frontend/frontend/categories/trims/lace.jpg" },
            action: { type: 'products', label: 'Lace', params: { categorySlug: 'laces-and-ribbons', businessCategory: 'Trims', category: 'Lace' } },
          },
          {
            id: 't-ribbons',
            label: 'Ribbons',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486899/stitchgrid/static/frontend/frontend/categories/trims/ribbons.jpg" },
            action: { type: 'products', label: 'Ribbons', params: { categorySlug: 'laces-and-ribbons', businessCategory: 'Trims', category: 'Ribbons' } },
          },
          {
            id: 't-drawcords',
            label: 'Drawcords',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486892/stitchgrid/static/frontend/frontend/categories/trims/drawcords.jpg" },
            action: { type: 'products', label: 'Drawcords', params: { businessCategory: 'Trims', category: 'Drawcords' } },
          },
          {
            id: 't-tapes',
            label: 'Tapes',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486899/stitchgrid/static/frontend/frontend/categories/trims/tapes.jpg" },
            action: { type: 'products', label: 'Tapes', params: { businessCategory: 'Trims', category: 'Tapes' } },
          },
        ],
      },
      {
        title: 'Other Accessories',
        layout: 'grid4',
        items: [
          {
            id: 't-snaps',
            label: 'Snaps',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486890/stitchgrid/static/frontend/frontend/categories/trims/buttons.jpg" },
            action: { type: 'products', label: 'Snaps', params: { businessCategory: 'Trims', category: 'Snaps' } },
          },
          {
            id: 't-hooks',
            label: 'Hooks',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486895/stitchgrid/static/frontend/frontend/categories/trims/hooks.jpg" },
            action: { type: 'products', label: 'Hooks', params: { businessCategory: 'Trims', category: 'Hooks' } },
          },
          {
            id: 't-eyelets',
            label: 'Eyelets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486894/stitchgrid/static/frontend/frontend/categories/trims/eyelets.jpg" },
            action: { type: 'products', label: 'Eyelets', params: { businessCategory: 'Trims', category: 'Eyelets' } },
          },
          {
            id: 't-other',
            label: 'Other Trims',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486897/stitchgrid/static/frontend/frontend/categories/trims/other-trims.jpg" },
            action: { type: 'products', label: 'Other Trims', params: { categorySlug: 'textile-accessories', businessCategory: 'Trims', category: 'Other Trims' } },
          },
        ],
      },
    ],
  },

  // 5. Sampling
  {
    key: 'sampling',
    sidebarLabel: 'Sampling',
    headerTitle: 'Sampling',
    showBackArrow: true,
    sidebarImage: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486820/stitchgrid/static/frontend/frontend/categories/sampling.png" },
    countCategoryKey: 'Sampling',
    banner: {
      title: 'Garment Sampling\nFrom Concept to Sample',
      subtitle: 'Proto • Fit • Size Set • Pre-Production',
      ctaLabel: 'Request a Sample',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486966/stitchgrid/static/mobile/mobile/image/categories/banners/sampling-banner.jpg" },
      action: { type: 'rfq', category: 'Sampling', productName: 'Garment Sampling Request' },
    },
    sections: [
      {
        title: 'Sampling Services',
        layout: 'grid4',
        items: [
          {
            id: 's-proto',
            label: 'Proto Sample',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg" },
            action: { type: 'rfq', category: 'Sampling', productName: 'Proto Sample Development' },
          },
          {
            id: 's-fit',
            label: 'Fit Sample',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486870/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-tops.jpg" },
            action: { type: 'rfq', category: 'Sampling', productName: 'Fit Sample Approval' },
          },
          {
            id: 's-sizeset',
            label: 'Size Set',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486889/stitchgrid/static/frontend/frontend/categories/sampling/size-set.jpg" },
            action: { type: 'rfq', category: 'Sampling', productName: 'Size Set Sampling' },
          },
          {
            id: 's-wash',
            label: 'Wash Sample',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486839/stitchgrid/static/frontend/frontend/categories/fabrics/denim.jpg" },
            action: { type: 'rfq', category: 'Sampling', productName: 'Wash & Shrinkage Sample' },
          },
        ],
      },
      {
        title: 'Sample Categories',
        layout: 'grid4',
        items: [
          {
            id: 'sc-tops',
            label: 'Tops',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg" },
            action: { type: 'products', label: 'Tops Samples', params: { businessCategory: 'Garments', category: 'Tops', q: 'T-Shirt' } },
          },
          {
            id: 'sc-bottoms',
            label: 'Bottoms',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486882/stitchgrid/static/frontend/frontend/categories/mens-wear/trousers.jpg" },
            action: { type: 'products', label: 'Bottoms Samples', params: { businessCategory: 'Garments', category: 'Bottoms' } },
          },
          {
            id: 'sc-dresses',
            label: 'Dresses',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486868/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-dresses.jpg" },
            action: { type: 'products', label: 'Dresses Samples', params: { categorySlug: 'dresses-and-kurtis', businessCategory: 'Garments', category: 'Dresses' } },
          },
          {
            id: 'sc-outerwear',
            label: 'Outerwear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg" },
            action: { type: 'products', label: 'Outerwear Samples', params: { categorySlug: 'jackets-and-coats', businessCategory: 'Garments', category: 'Outerwear' } },
          },
        ],
      },
      {
        title: 'Why Use Our Sampling?',
        layout: 'iconRow4',
        items: [
          {
            id: 'sy-quick',
            label: 'Quick\nTurnaround',
            icon: 'clock-fast',
            action: {
              type: 'service_modal',
              title: 'Quick Turnaround Sampling',
              subtitle: 'Connect with verified sampling units offering 5–10 day proto & fit sample dispatch.',
              searchTerm: 'Sampling',
              businessCategory: 'Sampling',
            },
          },
          {
            id: 'sy-fit',
            label: 'Accurate\nFit & Size',
            icon: 'tape-measure',
            action: {
              type: 'service_modal',
              title: 'Accurate Fit & Size Grading',
              subtitle: 'Work directly with experienced pattern masters and garment technicians for graded specs.',
              searchTerm: 'Pattern',
              businessCategory: 'Sampling',
            },
          },
          {
            id: 'sy-prod',
            label: 'Production\nReady',
            icon: 'check-decagram-outline',
            action: {
              type: 'service_modal',
              title: 'Production-Ready Tech Approval',
              subtitle: 'Finalize stitching tolerances, trim BOMs, and shrinkage tests before bulk cutting.',
              searchTerm: 'Quality',
              businessCategory: 'Garments',
            },
          },
          {
            id: 'sy-bulk',
            label: 'Bulk\nConversion',
            icon: 'factory',
            action: { type: 'products', label: 'Bulk Garments', params: { businessCategory: 'Garments', hasPriceTiers: 'true' } },
          },
        ],
      },
    ],
  },

  // 6. Manufacturing
  {
    key: 'manufacturing',
    sidebarLabel: 'Manufacturing',
    headerTitle: 'Manufacturing',
    showBackArrow: true,
    sidebarIcon: 'factory',
    banner: {
      title: 'Apparel Manufacturing\nat Scale',
      subtitle: 'Cut • Stitch • Finish • Pack • Deliver',
      ctaLabel: 'Start Manufacturing',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486963/stitchgrid/static/mobile/mobile/image/categories/banners/manufacturing-banner.jpg" },
      action: { type: 'rfq', category: 'Garments', productName: 'Custom Bulk Manufacturing' },
    },
    sections: [
      {
        title: 'Manufacturing Services',
        layout: 'grid4',
        items: [
          {
            id: 'mfg-cutting',
            label: 'Cutting',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486872/stitchgrid/static/frontend/frontend/categories/manufacturing/cutting.jpg" },
            action: {
              type: 'service_modal',
              title: 'Precision Fabric Cutting',
              subtitle: 'CAD marker planning & automated multi-layer cutting lines for garments.',
              searchTerm: 'Cutting',
              businessCategory: 'Garments',
            },
          },
          {
            id: 'mfg-stitching',
            label: 'Stitching',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486877/stitchgrid/static/frontend/frontend/categories/manufacturing/stitching.jpg" },
            action: {
              type: 'service_modal',
              title: 'Garment Stitching & Assembly',
              subtitle: 'High-speed lockstitch, overlock, and flatlock production lines at scale.',
              searchTerm: 'Stitching',
              businessCategory: 'Garments',
            },
          },
          {
            id: 'mfg-printing',
            label: 'Printing',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486875/stitchgrid/static/frontend/frontend/categories/manufacturing/printing.jpg" },
            action: { type: 'products', label: 'Printing Services', params: { categorySlug: 'printing', category: 'Printing' } },
          },
          {
            id: 'mfg-embroidery',
            label: 'Embroidery',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486873/stitchgrid/static/frontend/frontend/categories/manufacturing/embroidery.jpg" },
            action: { type: 'products', label: 'Embroidery Services', params: { categorySlug: 'embroidery', category: 'Embroidery' } },
          },
          {
            id: 'mfg-washing',
            label: 'Washing',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486878/stitchgrid/static/frontend/frontend/categories/manufacturing/washing.jpg" },
            action: { type: 'products', label: 'Washing & Finishing', params: { categorySlug: 'washing-and-finishing', category: 'Washing & Finishing' } },
          },
          {
            id: 'mfg-finishing',
            label: 'Finishing',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg" },
            action: { type: 'products', label: 'Finishing Services', params: { categorySlug: 'washing-and-finishing', category: 'Finishing' } },
          },
          {
            id: 'mfg-packaging',
            label: 'Packaging',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486874/stitchgrid/static/frontend/frontend/categories/manufacturing/packaging.jpg" },
            action: { type: 'products', label: 'Apparel Packaging', params: { categorySlug: 'packaging', category: 'Packaging' } },
          },
          {
            id: 'mfg-privatelabel',
            label: 'Private Label',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486876/stitchgrid/static/frontend/frontend/categories/manufacturing/private-label.jpg" },
            action: { type: 'products', label: 'Private Label Manufacturing', params: { customization: 'true', businessCategory: 'Garments' } },
          },
        ],
      },
      {
        title: 'Production Support',
        layout: 'iconRow4',
        items: [
          {
            id: 'ps-moq',
            label: 'MOQ\nFlexibility',
            icon: 'scale-balance',
            action: { type: 'products', label: 'Flexible MOQ', params: { sort: 'LOW_MOQ' } },
          },
          {
            id: 'ps-qc',
            label: 'Quality\nControl',
            icon: 'shield-check-outline',
            action: {
              type: 'service_modal',
              title: 'Inline & Final Quality Control',
              subtitle: 'AQL 2.5 garment inspection, fabric GSM verification, and wash-fastness checks.',
              searchTerm: 'Garment',
              businessCategory: 'Garments',
            },
          },
          {
            id: 'ps-ontime',
            label: 'On-Time\nDelivery',
            icon: 'truck-fast-outline',
            action: { type: 'products', label: 'Ready Dispatch Products', params: { stockType: 'READY_STOCK' } },
          },
          {
            id: 'ps-export',
            label: 'Export\nSupport',
            icon: 'earth',
            action: {
              type: 'service_modal',
              title: 'Global Export & Compliance',
              subtitle: 'FOB / CIF export-ready garment manufacturers with verified factory compliance.',
              searchTerm: 'Manufacturer',
              businessCategory: 'Garments',
            },
          },
        ],
      },
    ],
  },

  // 7. Men's Wear
  {
    key: 'mens-wear',
    sidebarLabel: "Men's Wear",
    headerTitle: "Men's Wear",
    showBackArrow: true,
    sidebarIcon: 'tshirt-crew',
    banner: {
      title: "Men's Wear Sourcing\n& Manufacturing",
      subtitle: 'Shirts • T-Shirts • Hoodies • Jackets • Trousers',
      ctaLabel: "Explore Men's Wear",
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486964/stitchgrid/static/mobile/mobile/image/categories/banners/mens-wear-banner.jpg" },
      action: { type: 'products', label: "Men's Wear", params: { categorySlug: 'mens-wear', gender: 'Men' } },
    },
    sections: [
      {
        title: 'Shop by Category',
        layout: 'grid4',
        items: [
          {
            id: 'mw-tshirts',
            label: 'T-Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg" },
            action: { type: 'products', label: "Men's T-Shirts", params: { businessCategory: 'Garments', category: 'T-Shirts', gender: 'Men' } },
          },
          {
            id: 'mw-shirts',
            label: 'Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg" },
            action: { type: 'products', label: "Men's Shirts", params: { businessCategory: 'Garments', category: 'Shirts', gender: 'Men' } },
          },
          {
            id: 'mw-polo',
            label: 'Polo Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486856/stitchgrid/static/frontend/frontend/categories/garments/polo-tshirts.png" },
            action: { type: 'products', label: "Men's Polo Shirts", params: { businessCategory: 'Garments', category: 'Polo Shirts', gender: 'Men' } },
          },
          {
            id: 'mw-hoodies',
            label: 'Hoodies',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486881/stitchgrid/static/frontend/frontend/categories/mens-wear/hoodies.jpg" },
            action: { type: 'products', label: "Men's Hoodies", params: { businessCategory: 'Garments', category: 'Hoodies', gender: 'Men' } },
          },
          {
            id: 'mw-sweatshirts',
            label: 'Sweatshirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486861/stitchgrid/static/frontend/frontend/categories/garments/sweatshirts.jpg" },
            action: { type: 'products', label: "Men's Sweatshirts", params: { businessCategory: 'Garments', category: 'Sweatshirts', gender: 'Men' } },
          },
          {
            id: 'mw-jackets',
            label: 'Jackets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg" },
            action: { type: 'products', label: "Men's Jackets", params: { businessCategory: 'Garments', category: 'Jackets', gender: 'Men' } },
          },
          {
            id: 'mw-jeans',
            label: 'Jeans',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png" },
            action: { type: 'products', label: "Men's Jeans", params: { categorySlug: 'jeans-and-denim-wear', businessCategory: 'Garments', category: 'Jeans', gender: 'Men' } },
          },
          {
            id: 'mw-trousers',
            label: 'Trousers',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486882/stitchgrid/static/frontend/frontend/categories/mens-wear/trousers.jpg" },
            action: { type: 'products', label: "Men's Trousers", params: { businessCategory: 'Garments', category: 'Trousers', gender: 'Men' } },
          },
          {
            id: 'mw-shorts',
            label: 'Shorts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486867/stitchgrid/static/frontend/frontend/categories/kids-wear/boys-sets.jpg" },
            action: { type: 'products', label: "Men's Shorts", params: { businessCategory: 'Garments', category: 'Shorts', gender: 'Men' } },
          },
          {
            id: 'mw-trackpants',
            label: 'Track Pants',
            icon: 'run-fast',
            action: { type: 'products', label: "Men's Track Pants", params: { categorySlug: 'sportswear-and-activewear', businessCategory: 'Garments', category: 'Track Pants', gender: 'Men' } },
          },
          {
            id: 'mw-suits',
            label: 'Suits',
            icon: 'tie',
            action: { type: 'products', label: "Men's Suits", params: { categorySlug: 'formal-wear', businessCategory: 'Garments', category: 'Suits', gender: 'Men' } },
          },
          {
            id: 'mw-blazers',
            label: 'Blazers',
            icon: 'coat-rack',
            action: { type: 'products', label: "Men's Blazers", params: { businessCategory: 'Garments', category: 'Blazers', gender: 'Men' } },
          },
          {
            id: 'mw-ethnic',
            label: 'Ethnic Wear',
            icon: 'star-crescent',
            action: { type: 'products', label: "Men's Ethnic Wear", params: { categorySlug: 'ethnic-wear', businessCategory: 'Garments', category: 'Ethnic Wear', gender: 'Men' } },
          },
          {
            id: 'mw-innerwear',
            label: 'Innerwear',
            icon: 'tshirt-v-outline',
            action: { type: 'products', label: "Men's Innerwear", params: { categorySlug: 'innerwear-and-loungewear', businessCategory: 'Garments', category: 'Innerwear', gender: 'Men' } },
          },
          {
            id: 'mw-winter',
            label: 'Winter Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486883/stitchgrid/static/frontend/frontend/categories/mens-wear/winter-wear.jpg" },
            action: { type: 'products', label: "Men's Winter Wear", params: { categorySlug: 'winter-wear', businessCategory: 'Garments', category: 'Winter Wear', gender: 'Men' } },
          },
          {
            id: 'mw-uniforms',
            label: 'Uniforms',
            icon: 'badge-account-outline',
            action: { type: 'products', label: "Men's Uniforms", params: { categorySlug: 'uniforms-and-workwear', businessCategory: 'Garments', category: 'Uniforms', gender: 'Men' } },
          },
        ],
      },
      {
        title: 'Shop by Collection',
        layout: 'grid4',
        items: [
          {
            id: 'mwc-casual',
            label: 'Casual Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486879/stitchgrid/static/frontend/frontend/categories/mens-wear/casual-wear.jpg" },
            action: { type: 'products', label: "Men's Casual Wear", params: { businessCategory: 'Garments', category: 'Casual Wear', gender: 'Men' } },
          },
          {
            id: 'mwc-work',
            label: 'Workwear',
            icon: 'briefcase-outline',
            action: { type: 'products', label: "Men's Workwear", params: { businessCategory: 'Garments', category: 'Workwear', gender: 'Men' } },
          },
          {
            id: 'mwc-sport',
            label: 'Sportswear',
            icon: 'run',
            action: { type: 'products', label: "Men's Sportswear", params: { businessCategory: 'Garments', category: 'Sportswear', gender: 'Men' } },
          },
          {
            id: 'mwc-ethnic',
            label: 'Ethnic Wear',
            icon: 'star-crescent',
            action: { type: 'products', label: "Men's Ethnic Wear", params: { businessCategory: 'Garments', category: 'Ethnic Wear', gender: 'Men' } },
          },
        ],
      },
    ],
  },

  // 8. Women's Wear
  {
    key: 'womens-wear',
    sidebarLabel: "Women's\nWear",
    headerTitle: "Women's Wear",
    showBackArrow: true,
    sidebarIcon: 'human-female',
    banner: {
      title: "Women's Wear\nSourcing & Production",
      subtitle: 'Kurtis • Dresses • Tops • Co-ords • Western',
      ctaLabel: "Explore Women's Wear",
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486968/stitchgrid/static/mobile/mobile/image/categories/banners/womens-wear-banner.jpg" },
      action: { type: 'products', label: "Women's Wear", params: { categorySlug: 'womens-wear', gender: 'Women' } },
    },
    sections: [
      {
        title: 'Shop by Category',
        layout: 'grid4',
        items: [
          {
            id: 'ww-kurtis',
            label: 'Kurtis',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486903/stitchgrid/static/frontend/frontend/categories/womens-wear/dresses.jpg" },
            action: { type: 'products', label: 'Kurtis', params: { businessCategory: 'Garments', category: 'Kurtis', gender: 'Women' } },
          },
          {
            id: 'ww-dresses',
            label: 'Dresses',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486903/stitchgrid/static/frontend/frontend/categories/womens-wear/dresses.jpg" },
            action: { type: 'products', label: 'Dresses', params: { businessCategory: 'Garments', category: 'Dresses', gender: 'Women' } },
          },
          {
            id: 'ww-tops',
            label: 'Tops',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486904/stitchgrid/static/frontend/frontend/categories/womens-wear/fusion-wear.jpg" },
            action: { type: 'products', label: 'Tops', params: { businessCategory: 'Garments', category: 'Tops', gender: 'Women' } },
          },
          {
            id: 'ww-coords',
            label: 'Co-ords',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486902/stitchgrid/static/frontend/frontend/categories/womens-wear/co-ords.jpg" },
            action: { type: 'products', label: 'Co-ords', params: { businessCategory: 'Garments', category: 'Co-ords', gender: 'Women' } },
          },
          {
            id: 'ww-skirts',
            label: 'Skirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486908/stitchgrid/static/frontend/frontend/categories/womens-wear/skirts.jpg" },
            action: { type: 'products', label: 'Skirts', params: { businessCategory: 'Garments', category: 'Skirts', gender: 'Women' } },
          },
          {
            id: 'ww-jeans',
            label: 'Jeans',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png" },
            action: { type: 'products', label: "Women's Jeans", params: { categorySlug: 'jeans-and-denim-wear', businessCategory: 'Garments', category: 'Jeans', gender: 'Women' } },
          },
          {
            id: 'ww-trousers',
            label: 'Trousers',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486909/stitchgrid/static/frontend/frontend/categories/womens-wear/trousers.jpg" },
            action: { type: 'products', label: "Women's Trousers", params: { businessCategory: 'Garments', category: 'Trousers', gender: 'Women' } },
          },
          {
            id: 'ww-tshirts',
            label: 'T-Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486864/stitchgrid/static/frontend/frontend/categories/garments/tshirts-icon.png" },
            action: { type: 'products', label: "Women's T-Shirts", params: { businessCategory: 'Garments', category: 'T-Shirts', gender: 'Women' } },
          },
          {
            id: 'ww-shirts',
            label: 'Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486858/stitchgrid/static/frontend/frontend/categories/garments/shirt-icon.png" },
            action: { type: 'products', label: "Women's Shirts", params: { businessCategory: 'Garments', category: 'Shirts', gender: 'Women' } },
          },
          {
            id: 'ww-hoodies',
            label: 'Hoodies',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486851/stitchgrid/static/frontend/frontend/categories/garments/hoodies-icon.png" },
            action: { type: 'products', label: "Women's Hoodies", params: { categorySlug: 'hoodies-and-sweatshirts', businessCategory: 'Garments', category: 'Hoodies', gender: 'Women' } },
          },
          {
            id: 'ww-jackets',
            label: 'Jackets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg" },
            action: { type: 'products', label: "Women's Jackets", params: { businessCategory: 'Garments', category: 'Jackets', gender: 'Women' } },
          },
          {
            id: 'ww-ethnic',
            label: 'Ethnic Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486880/stitchgrid/static/frontend/frontend/categories/mens-wear/ethnic-wear.jpg" },
            action: { type: 'products', label: "Women's Ethnic Wear", params: { businessCategory: 'Garments', category: 'Ethnic Wear', gender: 'Women' } },
          },
        ],
      },
      {
        title: 'Shop by Collection',
        layout: 'grid4',
        items: [
          {
            id: 'wwc-casual',
            label: 'Casual',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486901/stitchgrid/static/frontend/frontend/categories/womens-wear/casual.jpg" },
            action: { type: 'products', label: "Women's Casual", params: { businessCategory: 'Garments', category: 'Casual', gender: 'Women' } },
          },
          {
            id: 'wwc-office',
            label: 'Office Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486905/stitchgrid/static/frontend/frontend/categories/womens-wear/office-wear.jpg" },
            action: { type: 'products', label: 'Office Wear', params: { businessCategory: 'Garments', category: 'Office Wear', gender: 'Women' } },
          },
          {
            id: 'wwc-party',
            label: 'Party Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486906/stitchgrid/static/frontend/frontend/categories/womens-wear/party-wear.jpg" },
            action: { type: 'products', label: 'Party Wear', params: { businessCategory: 'Garments', category: 'Party Wear', gender: 'Women' } },
          },
          {
            id: 'wwc-fusion',
            label: 'Fusion Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486904/stitchgrid/static/frontend/frontend/categories/womens-wear/fusion-wear.jpg" },
            action: { type: 'products', label: 'Fusion Wear', params: { businessCategory: 'Garments', category: 'Fusion Wear', gender: 'Women' } },
          },
        ],
      },
    ],
  },

  // 9. Kids Wear
  {
    key: 'kids-wear',
    sidebarLabel: 'Kids Wear',
    headerTitle: 'Kids Wear',
    showBackArrow: true,
    sidebarIcon: 'teddy-bear',
    banner: {
      title: 'Kids Wear Sourcing\n& Manufacturing',
      subtitle: 'T-Shirts • Shirts • Dresses • Sets • Uniforms',
      ctaLabel: 'Explore Kids Wear',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486962/stitchgrid/static/mobile/mobile/image/categories/banners/kids-wear-banner.jpg" },
      action: { type: 'products', label: 'Kids Wear', params: { categorySlug: 'kids-wear', businessCategory: 'Garments', category: 'Kidswear' } },
    },
    sections: [
      {
        title: 'Shop by Category',
        layout: 'grid4',
        items: [
          {
            id: 'kw-btshirts',
            label: 'Boys T-Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg" },
            action: { type: 'products', label: 'Boys T-Shirts', params: { businessCategory: 'Garments', category: 'Boys T-Shirts' } },
          },
          {
            id: 'kw-bshirts',
            label: 'Boys Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486859/stitchgrid/static/frontend/frontend/categories/garments/shirts.jpg" },
            action: { type: 'products', label: 'Boys Shirts', params: { businessCategory: 'Garments', category: 'Boys Shirts' } },
          },
          {
            id: 'kw-bsets',
            label: 'Boys Sets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486867/stitchgrid/static/frontend/frontend/categories/kids-wear/boys-sets.jpg" },
            action: { type: 'products', label: 'Boys Sets', params: { businessCategory: 'Garments', category: 'Boys Sets' } },
          },
          {
            id: 'kw-gdresses',
            label: 'Girls Dresses',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486868/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-dresses.jpg" },
            action: { type: 'products', label: 'Girls Dresses', params: { businessCategory: 'Garments', category: 'Girls Dresses' } },
          },
          {
            id: 'kw-gtops',
            label: 'Girls Tops',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486870/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-tops.jpg" },
            action: { type: 'products', label: 'Girls Tops', params: { businessCategory: 'Garments', category: 'Girls Tops' } },
          },
          {
            id: 'kw-gsets',
            label: 'Girls Sets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486869/stitchgrid/static/frontend/frontend/categories/kids-wear/girls-sets.jpg" },
            action: { type: 'products', label: 'Girls Sets', params: { businessCategory: 'Garments', category: 'Girls Sets' } },
          },
          {
            id: 'kw-uniforms',
            label: 'School Uniforms',
            icon: 'school-outline',
            action: { type: 'products', label: 'School Uniforms', params: { businessCategory: 'Garments', category: 'School Uniforms' } },
          },
          {
            id: 'kw-hoodies',
            label: 'Hoodies',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486851/stitchgrid/static/frontend/frontend/categories/garments/hoodies-icon.png" },
            action: { type: 'products', label: 'Kids Hoodies', params: { categorySlug: 'hoodies-and-sweatshirts', businessCategory: 'Garments', category: 'Hoodies', gender: 'Kids' } },
          },
          {
            id: 'kw-jeans',
            label: 'Jeans',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png" },
            action: { type: 'products', label: 'Kids Jeans', params: { categorySlug: 'jeans-and-denim-wear', businessCategory: 'Garments', category: 'Jeans', gender: 'Kids' } },
          },
          {
            id: 'kw-baby',
            label: 'Baby Clothing',
            icon: 'baby-carriage',
            action: { type: 'products', label: 'Baby Clothing', params: { categorySlug: 'baby-clothing', businessCategory: 'Garments', category: 'Baby Clothing' } },
          },
          {
            id: 'kw-winter',
            label: 'Winter Wear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486871/stitchgrid/static/frontend/frontend/categories/kids-wear/winter-wear.jpg" },
            action: { type: 'products', label: 'Kids Winter Wear', params: { categorySlug: 'winter-wear', businessCategory: 'Garments', category: 'Winter Wear' } },
          },
          {
            id: 'kw-nightwear',
            label: 'Nightwear',
            icon: 'weather-night',
            action: { type: 'products', label: 'Kids Nightwear', params: { categorySlug: 'nightwear', businessCategory: 'Garments', category: 'Nightwear', gender: 'Kids' } },
          },
        ],
      },
      {
        title: 'Shop by Age',
        layout: 'grid4',
        items: [
          {
            id: 'kwa-0-2',
            label: '0–2 Years',
            icon: 'baby-face-outline',
            action: { type: 'products', label: '0–2 Years Kids', params: { categorySlug: 'baby-clothing', businessCategory: 'Garments', category: 'Baby Clothing' } },
          },
          {
            id: 'kwa-3-5',
            label: '3–5 Years',
            icon: 'teddy-bear',
            action: { type: 'products', label: '3–5 Years Kids', params: { categorySlug: 'kids-wear', businessCategory: 'Garments', category: 'Kidswear' } },
          },
          {
            id: 'kwa-6-9',
            label: '6–9 Years',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486866/stitchgrid/static/frontend/frontend/categories/kids-wear/age-6-9.jpg" },
            action: { type: 'products', label: '6–9 Years Kids', params: { categorySlug: 'kids-wear', businessCategory: 'Garments', category: 'Kidswear' } },
          },
          {
            id: 'kwa-10-14',
            label: '10–14 Years',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486865/stitchgrid/static/frontend/frontend/categories/kids-wear/age-10-14.jpg" },
            action: { type: 'products', label: '10–14 Years Youth', params: { businessCategory: 'Garments', category: 'T-Shirts' } },
          },
        ],
      },
    ],
  },

  // 10. Unisex
  {
    key: 'unisex',
    sidebarLabel: 'Unisex',
    headerTitle: 'Unisex Wear',
    showBackArrow: true,
    sidebarIcon: 'account-group-outline',
    banner: {
      title: 'Unisex Apparel\nSourcing & Bulk',
      subtitle: 'Oversized Tees • Hoodies • Sweatshirts • Uniforms',
      ctaLabel: 'Explore Unisex Wear',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486887/stitchgrid/static/frontend/frontend/categories/more/segment-unisex.jpg" },
      action: { type: 'products', label: 'Unisex Wear', params: { gender: 'Unisex', businessCategory: 'Garments' } },
    },
    sections: [
      {
        title: 'Shop by Category',
        layout: 'grid4',
        items: [
          {
            id: 'ux-tshirts',
            label: 'T-Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486862/stitchgrid/static/frontend/frontend/categories/garments/t-shirts.jpg" },
            action: { type: 'products', label: 'Unisex T-Shirts', params: { businessCategory: 'Garments', category: 'T-Shirts', gender: 'Unisex' } },
          },
          {
            id: 'ux-hoodies',
            label: 'Hoodies',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486852/stitchgrid/static/frontend/frontend/categories/garments/hoodies.jpg" },
            action: { type: 'products', label: 'Unisex Hoodies', params: { categorySlug: 'hoodies-and-sweatshirts', businessCategory: 'Garments', category: 'Hoodies', gender: 'Unisex' } },
          },
          {
            id: 'ux-sweatshirts',
            label: 'Sweatshirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486861/stitchgrid/static/frontend/frontend/categories/garments/sweatshirts.jpg" },
            action: { type: 'products', label: 'Unisex Sweatshirts', params: { categorySlug: 'hoodies-and-sweatshirts', businessCategory: 'Garments', category: 'Sweatshirts', gender: 'Unisex' } },
          },
          {
            id: 'ux-polo',
            label: 'Polo Shirts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486855/stitchgrid/static/frontend/frontend/categories/garments/polo-shirts.jpg" },
            action: { type: 'products', label: 'Unisex Polo Shirts', params: { businessCategory: 'Garments', category: 'Polo Shirts', gender: 'Unisex' } },
          },
          {
            id: 'ux-jackets',
            label: 'Jackets',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486853/stitchgrid/static/frontend/frontend/categories/garments/jackets.jpg" },
            action: { type: 'products', label: 'Unisex Jackets', params: { businessCategory: 'Garments', category: 'Jackets', gender: 'Unisex' } },
          },
          {
            id: 'ux-trackpants',
            label: 'Track Pants',
            icon: 'run-fast',
            action: { type: 'products', label: 'Unisex Track Pants', params: { categorySlug: 'sportswear-and-activewear', businessCategory: 'Garments', category: 'Track Pants', gender: 'Unisex' } },
          },
          {
            id: 'ux-shorts',
            label: 'Shorts',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486860/stitchgrid/static/frontend/frontend/categories/garments/shorts.png" },
            action: { type: 'products', label: 'Unisex Shorts', params: { businessCategory: 'Garments', category: 'Shorts', gender: 'Unisex' } },
          },
          {
            id: 'ux-uniforms',
            label: 'Uniforms',
            icon: 'badge-account-outline',
            action: { type: 'products', label: 'Unisex Uniforms', params: { categorySlug: 'uniforms-and-workwear', businessCategory: 'Garments', category: 'Uniforms', gender: 'Unisex' } },
          },
        ],
      },
      {
        title: 'Shop by Collection',
        layout: 'grid4',
        items: [
          {
            id: 'uxc-casual',
            label: 'Streetwear',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486879/stitchgrid/static/frontend/frontend/categories/mens-wear/casual-wear.jpg" },
            action: { type: 'products', label: 'Unisex Streetwear', params: { businessCategory: 'Garments', category: 'Hoodies', gender: 'Unisex' } },
          },
          {
            id: 'uxc-active',
            label: 'Athleisure',
            icon: 'run',
            action: { type: 'products', label: 'Unisex Athleisure', params: { categorySlug: 'sportswear-and-activewear', businessCategory: 'Garments', gender: 'Unisex' } },
          },
          {
            id: 'uxc-work',
            label: 'Corporate Wear',
            icon: 'briefcase-outline',
            action: { type: 'products', label: 'Unisex Workwear', params: { categorySlug: 'uniforms-and-workwear', businessCategory: 'Garments', gender: 'Unisex' } },
          },
          {
            id: 'uxc-winter',
            label: 'Winter Fleece',
            image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486883/stitchgrid/static/frontend/frontend/categories/mens-wear/winter-wear.jpg" },
            action: { type: 'products', label: 'Unisex Winter Wear', params: { categorySlug: 'winter-wear', businessCategory: 'Garments', gender: 'Unisex' } },
          },
        ],
      },
    ],
  },

  // 11. More
  {
    key: 'more',
    sidebarLabel: 'More',
    headerTitle: 'More',
    showBackArrow: true,
    sidebarIcon: 'view-grid-outline',
    banner: {
      title: 'Explore More\nCategories & Services',
      subtitle: 'Discover additional sourcing, production & business solutions',
      ctaLabel: 'Explore More',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486965/stitchgrid/static/mobile/mobile/image/categories/banners/more-banner.jpg" },
      action: { type: 'products', label: 'All Marketplace Products', params: { categorySlug: 'all-categories' } },
    },
    sections: [
      {
        title: 'Additional Categories',
        layout: 'grid4',
        items: [
          {
            id: 'more-sustainable',
            label: 'Sustainable Fabrics',
            icon: 'leaf',
            action: { type: 'products', label: 'Sustainable Fabrics', params: { categorySlug: 'sustainable-materials', category: 'Sustainable Materials' } },
          },
          {
            id: 'more-custom',
            label: 'Custom Manufacturing',
            icon: 'cog-outline',
            action: { type: 'products', label: 'Custom Manufacturing', params: { customization: 'true', campaign: 'Custom Manufacturing' } },
          },
          {
            id: 'more-private',
            label: 'Private Label',
            icon: 'tshirt-v-outline',
            action: { type: 'products', label: 'Private Label', params: { customization: 'true', businessCategory: 'Garments' } },
          },
          {
            id: 'more-bulk',
            label: 'Bulk Orders',
            icon: 'package-variant-closed',
            action: { type: 'products', label: 'Bulk Orders', params: { hasPriceTiers: 'true', sort: 'POPULAR', campaign: 'Bulk Orders' } },
          },
          {
            id: 'more-designer',
            label: 'Designer Fabrics',
            icon: 'scissors-cutting',
            action: { type: 'products', label: 'Designer Fabrics', params: { categorySlug: 'fabrics', businessCategory: 'Fabrics', category: 'Fabrics' } },
          },
          {
            id: 'more-techpacks',
            label: 'Tech Packs',
            icon: 'file-document-edit-outline',
            action: {
              type: 'service_modal',
              title: 'Tech Pack Development',
              subtitle: 'Turn sketches into measurement charts, POM grading tables, and trim BOMs for factories.',
              searchTerm: 'Sampling',
              businessCategory: 'Sampling',
            },
          },
          {
            id: 'more-cad',
            label: 'CAD / Pattern Making',
            icon: 'vector-square',
            action: {
              type: 'service_modal',
              title: 'CAD & Digital Pattern Making',
              subtitle: 'Work with verified CAD technicians for digitized grading markers and DXF patterns.',
              searchTerm: 'Pattern',
              businessCategory: 'Sampling',
            },
          },
          {
            id: 'more-packaging',
            label: 'Packaging Solutions',
            icon: 'cube-send',
            action: { type: 'products', label: 'Packaging Solutions', params: { categorySlug: 'packaging', category: 'Packaging' } },
          },
          {
            id: 'more-qc',
            label: 'Quality Inspection',
            icon: 'magnify-scan',
            action: {
              type: 'service_modal',
              title: 'Pre-Shipment Quality Inspection',
              subtitle: 'Factory audits, inline garment defect tracking, and AQL inspection before dispatch.',
              searchTerm: 'Quality',
              businessCategory: 'Garments',
            },
          },
          {
            id: 'more-testing',
            label: 'Fabric Testing',
            icon: 'flask-outline',
            action: {
              type: 'service_modal',
              title: 'Lab Fabric Testing',
              subtitle: 'GSM verification, tear strength, shrinkage, and colorfastness checks for bulk fabric.',
              searchTerm: 'Cotton',
              businessCategory: 'Fabrics',
            },
          },
          {
            id: 'more-compliance',
            label: 'Compliance & Certifications',
            icon: 'certificate-outline',
            action: {
              type: 'service_modal',
              title: 'Verified Supplier Compliance',
              subtitle: 'Source from OEKO-TEX, GOTS, ISO, and BSCI verified textile & garment factories.',
              searchTerm: 'Garment',
              businessCategory: 'Garments',
            },
          },
          {
            id: 'more-consult',
            label: 'Consultation & Support',
            icon: 'headset',
            action: { type: 'rfq', category: 'Garments', productName: 'Sourcing Consultation RFQ' },
          },
        ],
      },
    ],
  },
];
