import React from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';

export const ORDERS_PURPLE = '#5B13EC';
export const ORDERS_LIGHT_PURPLE = '#F4EFFC';
export const ORDERS_GREEN = '#10B981';

export type StepNodeState = 'done' | 'active' | 'pending' | 'warning';

export function OrderHeaderChrome({
  title,
  onBack,
}: {
  title: string;
  onBack?: () => void;
}) {
  const router = useRouter();
  return (
    <>
      <AppHeader
        role="BUYER"
        activeSection="orders"
        buyerHomeHeader
        showLogo
        showCart
      />
      <View style={styles.subHeader}>
        <Pressable
          onPress={() => (onBack ? onBack() : router.back())}
          hitSlop={10}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={`Back from ${title}`}
        >
          <MaterialCommunityIcons name="arrow-left" size={22} color="#111827" />
        </Pressable>
        <Text style={styles.subHeaderTitle} numberOfLines={1}>
          {title}
        </Text>
      </View>
    </>
  );
}

export function OrderFilterBar<T extends string>({
  tabs,
  activeTab,
  onSelect,
  search,
  onChangeSearch,
}: {
  tabs: { key: T; label: string; count: number }[];
  activeTab: T;
  onSelect: (key: T) => void;
  search: string;
  onChangeSearch: (value: string) => void;
}) {
  return (
    <View style={styles.filterBlock}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterPillsRow}
      >
        {tabs.map(tab => {
          const isActive = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              style={[styles.filterPill, isActive && styles.filterPillActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <Text style={[styles.filterPillText, isActive && styles.filterPillTextActive]}>
                {tab.label} ({tab.count})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={18} color="#6B7280" />
        <TextInput
          value={search}
          onChangeText={onChangeSearch}
          placeholder="Search by Order ID, Supplier..."
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
          returnKeyType="search"
        />
        {search.length > 0 ? (
          <Pressable onPress={() => onChangeSearch('')} hitSlop={8}>
            <MaterialCommunityIcons name="close-circle" size={16} color="#9CA3AF" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function OrderHorizontalStepper({
  steps,
}: {
  steps: { label: string; state: StepNodeState }[];
}) {
  return (
    <View style={styles.stepperWrap}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const lineDone = step.state === 'done';
        return (
          <View key={`${step.label}-${index}`} style={styles.stepSlot}>
            <View style={styles.stepNodeRow}>
              <View
                style={[
                  styles.stepLineHalf,
                  index === 0 && { backgroundColor: 'transparent' },
                  index > 0 &&
                    (steps[index - 1].state === 'done'
                      ? { backgroundColor: ORDERS_GREEN }
                      : undefined),
                ]}
              />
              <View
                style={[
                  styles.stepDot,
                  step.state === 'done' && { backgroundColor: ORDERS_GREEN, borderColor: ORDERS_GREEN },
                  step.state === 'active' && { backgroundColor: ORDERS_PURPLE, borderColor: ORDERS_PURPLE },
                  step.state === 'warning' && { backgroundColor: '#F59E0B', borderColor: '#F59E0B' },
                ]}
              >
                {step.state === 'done' ? (
                  <MaterialCommunityIcons name="check" size={11} color="#FFFFFF" />
                ) : step.state === 'active' || step.state === 'warning' ? (
                  <View style={styles.stepInnerDot} />
                ) : null}
              </View>
              <View
                style={[
                  styles.stepLineHalf,
                  isLast && { backgroundColor: 'transparent' },
                  !isLast && lineDone && { backgroundColor: ORDERS_GREEN },
                ]}
              />
            </View>
            <Text style={styles.stepLabel} numberOfLines={2}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export function OrderProductPreview({
  imageUri,
  title,
  qtyLabel,
  amountLabel,
  onPress,
}: {
  imageUri: string;
  title: string;
  qtyLabel: string;
  amountLabel: string;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.productRow}>
      <View style={styles.productThumbBox}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.productThumbImg} resizeMode="contain" />
        ) : (
          <MaterialCommunityIcons name="tshirt-crew-outline" size={28} color="#9CA3AF" />
        )}
      </View>
      <View style={styles.productInfo}>
        <Text numberOfLines={2} style={styles.productName}>
          {title}
        </Text>
        <Text style={styles.productQty}>{qtyLabel}</Text>
        <Text style={styles.productAmount}>{amountLabel}</Text>
      </View>
      <MaterialCommunityIcons name="chevron-right" size={20} color="#6B7280" />
    </Pressable>
  );
}

export function OrdersBottomNavigation() {
  const router = useRouter();
  return (
    <AppBottomNav
      role="BUYER"
      activeSection="orders"
      onNavigate={section => {
        if (section === 'home') {
          router.replace('/workspace?role=BUYER' as any);
          return;
        }
        if (section === 'orders') {
          router.replace({ pathname: '/buyer/[section]', params: { section: 'orders' } } as any);
          return;
        }
        router.push({ pathname: '/buyer/[section]', params: { section } } as any);
      }}
    />
  );
}

const styles = StyleSheet.create({
  subHeader: {
    height: 46,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1EEFA',
  },
  backBtn: {
    padding: 2,
  },
  subHeaderTitle: {
    flex: 1,
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.2,
  },
  filterBlock: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterPillActive: {
    backgroundColor: ORDERS_PURPLE,
    borderColor: ORDERS_PURPLE,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
  },
  filterPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  searchBox: {
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#111827',
    padding: 0,
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 6,
    marginBottom: 4,
  },
  stepSlot: {
    flex: 1,
    alignItems: 'center',
  },
  stepNodeRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  stepLineHalf: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#E5E7EB',
  },
  stepDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepInnerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  stepLabel: {
    marginTop: 4,
    fontSize: 10,
    lineHeight: 12.5,
    color: '#4B5563',
    fontWeight: '500',
    textAlign: 'center',
    paddingHorizontal: 2,
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
  },
  productThumbBox: {
    width: 62,
    height: 62,
    borderRadius: 10,
    backgroundColor: '#F8F7FC',
    borderWidth: 1,
    borderColor: '#EFEBF8',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productThumbImg: {
    width: '100%',
    height: '100%',
  },
  productInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  productName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  productQty: {
    fontSize: 12,
    color: '#6B7280',
  },
  productAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
    marginTop: 1,
  },
});
