import { ImageSourcePropType } from 'react-native';

export const PROMOTIONAL_BANNER_ASSETS = {
  'fabric-to-fashion': {
    video: require('../../assets/image/banners/fabric-to-fashion/fabric-to-fashion.mp4') as number,
    poster: require('../../assets/welcome-fabrics.jpg') as ImageSourcePropType,
  },
  'floating-products': [
    {
      label: 'Garments',
      image: require('../../assets/image/banners/floating-products/showcase-garments.jpg') as ImageSourcePropType,
    },
    {
      label: 'Fabrics',
      image: require('../../assets/image/banners/floating-products/showcase-fabrics.jpg') as ImageSourcePropType,
    },
    {
      label: 'Shirts',
      image: require('../../assets/image/banners/floating-products/showcase-shirts.jpg') as ImageSourcePropType,
    },
    {
      label: 'Trims',
      image: require('../../assets/image/banners/floating-products/showcase-trims.jpg') as ImageSourcePropType,
    },
  ],
  'new-collection': [
    require('../../assets/image/banners/new-collection/model-pink-overshirt.png') as ImageSourcePropType,
    require('../../assets/image/banners/new-collection/model-puffer-jacket.png') as ImageSourcePropType,
    require('../../assets/image/banners/new-collection/model-olive-overshirt.png') as ImageSourcePropType,
    require('../../assets/image/banners/new-collection/model-knit-sweater.png') as ImageSourcePropType,
  ],
  manufacturing: {
    video: require('../../assets/image/banners/manufacturing/sewing-machine.mp4') as number,
    poster: require('../../assets/image/banners/manufacturing/sewing-machine-stitching.jpg') as ImageSourcePropType,
  },
  'trending-products': [
    [
      {
        label: 'Hoodies',
        image: require('../../assets/image/banners/trending-products/photo-garments.jpg') as ImageSourcePropType,
      },
      {
        label: 'Denim',
        image: require('../../assets/image/banners/trending-products/photo-fabrics.jpg') as ImageSourcePropType,
      },
    ],
    [
      {
        label: 'Zippers & Trims',
        image: require('../../assets/image/banners/trending-products/photo-trims.jpg') as ImageSourcePropType,
      },
      {
        label: 'Woven Shirts',
        image: require('../../assets/image/banners/trending-products/photo-shirts.jpg') as ImageSourcePropType,
      },
    ],
  ],
};
