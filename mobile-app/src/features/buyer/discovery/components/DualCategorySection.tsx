import React, { memo, useCallback } from 'react';
import {
  FlatList,
  Image,
  ListRenderItem,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { getMarketplaceCategoryImage } from '@/constants';
import type { MarketplaceCategory } from '@/types';
import { ui } from '@/theme/ui';

export interface DualCategorySectionProps {
  supplierSourcing: MarketplaceCategory[];
  productGarment: MarketplaceCategory[];
  selectedSlug: string;
  loading?: boolean;
  error?: string;
  onSelectCategory: (category: MarketplaceCategory) => void;
  onRetry?: () => void;
}

const SKELETON_COUNT = 6;

const CategoryCircleItem = memo(function CategoryCircleItem({
  item,
  isSelected,
  circleSize,
  itemWidth,
  onPress,
}: {
  item: MarketplaceCategory;
  isSelected: boolean;
  circleSize: number;
  itemWidth: number;
  onPress: (category: MarketplaceCategory) => void;
}) {
  const imageSource = getMarketplaceCategoryImage(item.slug, item.imageRef);
  const isAllCategories = item.slug === 'all-categories';
  const highlighted = isSelected || (isAllCategories && !selectedActiveFlag(item, isSelected));

  return (
    <Pressable
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={item.name}
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [
        styles.itemContainer,
        { width: itemWidth },
        pressed && styles.itemPressed,
      ]}
    >
      <View
        style={[
          styles.circleFrame,
          {
            width: circleSize,
            height: circleSize,
            borderRadius: circleSize / 2,
          },
          isAllCategories && styles.allCategoriesFrame,
          isSelected && styles.circleFrameActive,
        ]}
      >
        {imageSource ? (
          <Image
            source={imageSource}
            resizeMode="contain"
            style={[
              styles.categoryImage,
              isAllCategories && styles.allCategoriesImage,
            ]}
          />
        ) : (
          <MaterialCommunityIcons
            name="shape-outline"
            size={24}
            color={highlighted ? ui.accent : '#6B7280'}
          />
        )}
      </View>

      <Text
        numberOfLines={2}
        ellipsizeMode="tail"
        style={[
          styles.categoryLabel,
          isSelected && styles.categoryLabelActive,
        ]}
      >
        {item.name}
      </Text>
    </Pressable>
  );
});

function selectedActiveFlag(_item: MarketplaceCategory, isSelected: boolean): boolean {
  return !isSelected;
}

export function DualCategorySection({
  supplierSourcing,
  productGarment,
  selectedSlug,
  loading = false,
  error = '',
  onSelectCategory,
  onRetry,
}: DualCategorySectionProps) {
  const { width } = useWindowDimensions();
  const isCompact = width < 360;
  const circleSize = isCompact ? 54 : 60;
  const itemWidth = isCompact ? 66 : 72;

  const renderCategoryItem: ListRenderItem<MarketplaceCategory> = useCallback(
    ({ item }) => (
      <CategoryCircleItem
        item={item}
        isSelected={selectedSlug === item.slug}
        circleSize={circleSize}
        itemWidth={itemWidth}
        onPress={onSelectCategory}
      />
    ),
    [selectedSlug, circleSize, itemWidth, onSelectCategory],
  );

  const keyExtractor = useCallback((item: MarketplaceCategory) => item.id || item.slug, []);

  if (loading && supplierSourcing.length === 0 && productGarment.length === 0) {
    return (
      <View style={styles.sectionContainer}>
        {[0, 1].map((rowIdx) => (
          <View key={rowIdx} style={styles.skeletonRow}>
            {Array.from({ length: SKELETON_COUNT }).map((_, idx) => (
              <View key={idx} style={[styles.itemContainer, { width: itemWidth }]}>
                <View
                  style={[
                    styles.skeletonCircle,
                    {
                      width: circleSize,
                      height: circleSize,
                      borderRadius: circleSize / 2,
                    },
                  ]}
                />
                <View style={styles.skeletonText} />
              </View>
            ))}
          </View>
        ))}
      </View>
    );
  }

  if (error && supplierSourcing.length === 0 && productGarment.length === 0) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText} numberOfLines={2}>
          {error}
        </Text>
        {onRetry ? (
          <Pressable onPress={onRetry} style={styles.retryButton} accessibilityRole="button">
            <Text style={styles.retryButtonText}>Retry</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (supplierSourcing.length === 0 && productGarment.length === 0) {
    return null;
  }

  return (
    <View style={styles.sectionContainer}>
      {supplierSourcing.length > 0 ? (
        <FlatList
          horizontal
          data={supplierSourcing}
          keyExtractor={keyExtractor}
          renderItem={renderCategoryItem}
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          decelerationRate="fast"
          initialNumToRender={7}
          maxToRenderPerBatch={10}
          windowSize={5}
          contentContainerStyle={styles.rowContent}
          style={styles.horizontalList}
          accessibilityLabel="Supplier and Sourcing Categories"
        />
      ) : null}

      {productGarment.length > 0 ? (
        <FlatList
          horizontal
          data={productGarment}
          keyExtractor={keyExtractor}
          renderItem={renderCategoryItem}
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled
          decelerationRate="fast"
          initialNumToRender={7}
          maxToRenderPerBatch={12}
          windowSize={5}
          contentContainerStyle={styles.rowContent}
          style={styles.horizontalList}
          accessibilityLabel="Product and Garment Categories"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sectionContainer: {
    marginHorizontal: -12,
    paddingTop: 6,
    paddingBottom: 11,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#EFEAF8',
    gap: 8,
  },
  horizontalList: {
    flexGrow: 0,
  },
  rowContent: {
    paddingHorizontal: 12,
    columnGap: 6,
    alignItems: 'flex-start',
  },
  itemContainer: {
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  itemPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.96 }],
  },
  circleFrame: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8E2F4',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 5,
    overflow: 'hidden',
    shadowColor: '#2B1F51',
    shadowOpacity: 0.06,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  allCategoriesFrame: {
    backgroundColor: '#F4EFFC',
    borderColor: '#7C3AED',
    borderWidth: 1.5,
  },
  circleFrameActive: {
    backgroundColor: '#F4EFFC',
    borderColor: ui.accent,
    borderWidth: 2,
    shadowColor: ui.accent,
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  categoryImage: {
    width: '100%',
    height: '100%',
  },
  allCategoriesImage: {
    width: '68%',
    height: '68%',
  },
  categoryLabel: {
    marginTop: 5,
    fontFamily: 'Inter',
    fontSize: 11,
    lineHeight: 13.5,
    fontWeight: '600',
    color: '#1F1B2E',
    textAlign: 'center',
    letterSpacing: -0.1,
  },
  categoryLabelActive: {
    color: ui.accent,
    fontWeight: '700',
  },
  skeletonRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    columnGap: 6,
    overflow: 'hidden',
  },
  skeletonCircle: {
    backgroundColor: '#F4EFFC',
    borderWidth: 1,
    borderColor: '#EAE2FA',
  },
  skeletonText: {
    marginTop: 6,
    width: 46,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#F1ECF9',
  },
  errorContainer: {
    marginHorizontal: -12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#FFF8FB',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#F3D8E6',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#6B213B',
    fontFamily: 'Inter',
  },
  retryButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: ui.accent,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
    fontFamily: 'Inter',
  },
});
