import type { ImageSourcePropType } from 'react-native';

export type PopularCategory = {
  id: string;
  label: string;
  icon: string;
  image?: ImageSourcePropType;
};

export const POPULAR_CATEGORIES: PopularCategory[] = [
  { id: 't-shirts', label: 'T-Shirts', icon: 'tshirt-crew', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486864/stitchgrid/static/frontend/frontend/categories/garments/tshirts-icon.png" } },
  { id: 'hoodies', label: 'Hoodies', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486851/stitchgrid/static/frontend/frontend/categories/garments/hoodies-icon.png" } },
  { id: 'shirts', label: 'Shirts', icon: 'tshirt-crew', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486858/stitchgrid/static/frontend/frontend/categories/garments/shirt-icon.png" } },
  { id: 'dresses', label: 'Dresses', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486935/stitchgrid/static/mobile/mobile/categories/clothing/dress.png" } },
  { id: 'polo-t-shirts', label: 'Polo T-Shirts', icon: 'tshirt-crew', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486856/stitchgrid/static/frontend/frontend/categories/garments/polo-tshirts.png" } },
  { id: 'sweatshirts', label: 'Sweatshirts', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486938/stitchgrid/static/mobile/mobile/categories/clothing/sweatshirts.png" } },
  { id: 'tops', label: 'Tops', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486939/stitchgrid/static/mobile/mobile/categories/clothing/tops.png" } },
  { id: 'kurtis', label: 'Kurtis', icon: 'hanger' },
  { id: 'jeans', label: 'Jeans', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486854/stitchgrid/static/frontend/frontend/categories/garments/jeans.png" } },
  { id: 'trousers', label: 'Trousers', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486863/stitchgrid/static/frontend/frontend/categories/garments/trousers.png" } },
  { id: 'shorts', label: 'Shorts', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486860/stitchgrid/static/frontend/frontend/categories/garments/shorts.png" } },
  { id: 'skirts', label: 'Skirts', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486937/stitchgrid/static/mobile/mobile/categories/clothing/skirts.png" } },
  { id: 'co-ord-sets', label: 'Co-ord Sets', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486934/stitchgrid/static/mobile/mobile/categories/clothing/co-ord%20set.png" } },
  { id: 'tracksuits', label: 'Tracksuits', icon: 'hanger' },
  { id: 'joggers', label: 'Joggers', icon: 'hanger' },
  { id: 'leggings', label: 'Leggings', icon: 'hanger' },
  { id: 'jackets', label: 'Jackets', icon: 'hanger', image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486936/stitchgrid/static/mobile/mobile/categories/clothing/jacket.png" } },
  { id: 'blazers', label: 'Blazers', icon: 'hanger' },
  { id: 'suits', label: 'Suits', icon: 'hanger' },
  { id: 'sweaters', label: 'Sweaters', icon: 'hanger' },
  { id: 'activewear', label: 'Activewear', icon: 'hanger' },
  { id: 'nightwear', label: 'Nightwear', icon: 'hanger' },
  { id: 'innerwear', label: 'Innerwear', icon: 'tshirt-crew' },
  { id: 'kidswear', label: 'Kidswear', icon: 'hanger' },
  { id: 'ethnic-wear', label: 'Ethnic Wear', icon: 'hanger' },
  { id: 'uniforms', label: 'Uniforms', icon: 'hanger' },
  { id: 'denim-wear', label: 'Denim Wear', icon: 'hanger' },
];
