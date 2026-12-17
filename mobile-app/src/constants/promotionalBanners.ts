import { ImageSourcePropType } from 'react-native';

export const PROMOTIONAL_BANNER_ASSETS = {
  'fabric-to-fashion': {
    video: require('../../assets/image/banners/fabric-to-fashion/fabric-to-fashion.mp4') as number,
    poster: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486786/stitchgrid/static/frontend/frontend/auth/welcome-fabrics.jpg" } as ImageSourcePropType,
  },
  'floating-products': [
    {
      label: 'Garments',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486911/stitchgrid/static/frontend/frontend/home/banners/floating-products/showcase-garments.jpg" } as ImageSourcePropType,
    },
    {
      label: 'Fabrics',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486910/stitchgrid/static/frontend/frontend/home/banners/floating-products/showcase-fabrics.jpg" } as ImageSourcePropType,
    },
    {
      label: 'Shirts',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486912/stitchgrid/static/frontend/frontend/home/banners/floating-products/showcase-shirts.jpg" } as ImageSourcePropType,
    },
    {
      label: 'Trims',
      image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486913/stitchgrid/static/frontend/frontend/home/banners/floating-products/showcase-trims.jpg" } as ImageSourcePropType,
    },
  ],
  'new-collection': [
    { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486917/stitchgrid/static/frontend/frontend/home/banners/new-collection/model-pink-overshirt.png" } as ImageSourcePropType,
    { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486918/stitchgrid/static/frontend/frontend/home/banners/new-collection/model-puffer-jacket.png" } as ImageSourcePropType,
    { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486916/stitchgrid/static/frontend/frontend/home/banners/new-collection/model-olive-overshirt.png" } as ImageSourcePropType,
    { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486915/stitchgrid/static/frontend/frontend/home/banners/new-collection/model-knit-sweater.png" } as ImageSourcePropType,
  ],
  manufacturing: {
    video: require('../../assets/image/banners/manufacturing/sewing-machine.mp4') as number,
    poster: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486914/stitchgrid/static/frontend/frontend/home/banners/manufacturing/sewing-machine-stitching.jpg" } as ImageSourcePropType,
  },
  'trending-products': [
    [
      {
        label: 'Hoodies',
        image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486921/stitchgrid/static/frontend/frontend/home/banners/trending-products/photo-garments.jpg" } as ImageSourcePropType,
      },
      {
        label: 'Denim',
        image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486919/stitchgrid/static/frontend/frontend/home/banners/trending-products/photo-fabrics.jpg" } as ImageSourcePropType,
      },
    ],
    [
      {
        label: 'Zippers & Trims',
        image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486923/stitchgrid/static/frontend/frontend/home/banners/trending-products/photo-trims.jpg" } as ImageSourcePropType,
      },
      {
        label: 'Woven Shirts',
        image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486922/stitchgrid/static/frontend/frontend/home/banners/trending-products/photo-shirts.jpg" } as ImageSourcePropType,
      },
    ],
  ],
};
