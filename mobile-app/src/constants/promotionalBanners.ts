import { ImageSourcePropType } from 'react-native';

export const PROMOTIONAL_BANNER_ASSETS = {
  'fabric-to-fashion': {
    fabricRoll: require('../../assets/image/banners/fabric-to-fashion/purple-fabric-roll.png'),
    purpleHoodie: require('../../assets/image/banners/fabric-to-fashion/purple-hoodie.png'),
  },
  'floating-products': {
    hoodie: require('../../assets/image/banners/floating-products/floating-hoodie.png'),
    tshirt: require('../../assets/image/banners/floating-products/floating-tshirt.png'),
    fabrics: require('../../assets/image/banners/floating-products/floating-fabrics.png'),
    spool: require('../../assets/image/banners/floating-products/floating-spool.png'),
  },
  'new-collection': [
    require('../../assets/image/banners/new-collection/model-pink-overshirt.png'),
    require('../../assets/image/banners/new-collection/model-puffer-jacket.png'),
    require('../../assets/image/banners/new-collection/model-olive-overshirt.png'),
    require('../../assets/image/banners/new-collection/model-knit-sweater.png'),
  ] as ImageSourcePropType[],
  manufacturing: {
    sewingHero: require('../../assets/image/banners/manufacturing/sewing-machine-stitching.jpg'),
  },
  'trending-products': [
    {
      label: 'Garments',
      image: require('../../assets/image/banners/trending-products/card-garments.png'),
    },
    {
      label: 'Fabrics',
      image: require('../../assets/image/banners/trending-products/card-fabrics.png'),
    },
    {
      label: 'Trims',
      image: require('../../assets/image/banners/trending-products/card-trims.png'),
    },
    {
      label: 'Sampling',
      image: require('../../assets/image/banners/trending-products/card-sampling.png'),
    },
  ] as { label: string; image: ImageSourcePropType }[],
};
