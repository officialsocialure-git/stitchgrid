import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';

export const SUPPLIER_PURPLE = '#5B13EC';
export const SUPPLIER_LIGHT_PURPLE = '#F4EFFC';
export const SUPPLIER_GREEN = '#10B981';

export function SupplierOrdersHeader({
  title,
  subtitle,
  unreadNotifications = 0,
  onBack,
  pillBack = false,
}: {
  title: string;
  subtitle: string;
  unreadNotifications?: number;
  onBack?: () => void;
  pillBack?: boolean;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.headerWrapper}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: Math.max(insets.top, 8) + 6,
            minHeight: Math.max(insets.top, 8) + 52,
          },
        ]}
      >
        <View style={styles.topBarInner}>
          <Text style={styles.brandText} accessibilityRole="header">
            <Text style={styles.brandDark}>STITCH</Text>
            <Text style={styles.brandPurple}>GRID</Text>
          </Text>

          <Pressable
            onPress={() =>
              router.push({ pathname: '/supplier/[section]', params: { section: 'notifications' } } as any)
            }
            hitSlop={10}
            style={({ pressed }) => [styles.bellBtn, pressed && { opacity: 0.65 }]}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
          >
            <MaterialCommunityIcons name="bell-outline" size={25} color={SUPPLIER_PURPLE} />
            {unreadNotifications > 0 ? (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>
                  {unreadNotifications > 99 ? '99+' : unreadNotifications}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>

      <View style={styles.subHeader}>
        <Pressable
          onPress={() => (onBack ? onBack() : router.back())}
          hitSlop={10}
          style={[styles.backBtn, pillBack && styles.backBtnPill]}
          accessibilityRole="button"
          accessibilityLabel={`Back from ${title}`}
        >
          <MaterialCommunityIcons name="arrow-left" size={22} color="#111827" />
        </Pressable>

        <View style={styles.titleBlock}>
          <Text style={styles.pageTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.pageSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function SupplierOrderSearchBar({
  search,
  onChangeSearch,
  placeholder,
  onPressFilter,
  filterActive = false,
  tintFilterButton = false,
  filterIconName = 'filter-outline',
}: {
  search: string;
  onChangeSearch: (v: string) => void;
  placeholder: string;
  onPressFilter?: () => void;
  filterActive?: boolean;
  tintFilterButton?: boolean;
  filterIconName?: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
}) {
  return (
    <View style={styles.searchRow}>
      <View style={styles.searchBox}>
        <MaterialCommunityIcons name="magnify" size={20} color="#6B7280" />
        <TextInput
          value={search}
          onChangeText={onChangeSearch}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
          returnKeyType="search"
        />
        {search.length > 0 ? (
          <Pressable onPress={() => onChangeSearch('')} hitSlop={8}>
            <MaterialCommunityIcons name="close-circle" size={17} color="#9CA3AF" />
          </Pressable>
        ) : null}
      </View>
      {onPressFilter ? (
        <Pressable
          onPress={onPressFilter}
          style={[
            styles.filterBtn,
            (tintFilterButton || filterActive) && styles.filterBtnTinted,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Filter or sort orders"
        >
          <MaterialCommunityIcons
            name={filterIconName}
            size={21}
            color={SUPPLIER_PURPLE}
          />
          {filterActive ? <View style={styles.filterActiveDot} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
}

export function SupplierFilterPills<T extends string>({
  tabs,
  activeTab,
  onSelect,
  equalWidth = false,
  softActiveStyle = false,
}: {
  tabs: { key: T; label: string; count?: number }[];
  activeTab: T;
  onSelect: (key: T) => void;
  equalWidth?: boolean;
  softActiveStyle?: boolean;
}) {
  if (equalWidth) {
    return (
      <View style={styles.equalTabsRow}>
        {tabs.map(tab => {
          const active = tab.key === activeTab;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              style={[
                styles.equalTabPill,
                active &&
                  (softActiveStyle ? styles.tabPillSoftActive : styles.tabPillSolidActive),
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.tabPillText,
                  active &&
                    (softActiveStyle
                      ? styles.tabPillSoftActiveText
                      : styles.tabPillSolidActiveText),
                ]}
              >
                {tab.count !== undefined ? `${tab.label} (${tab.count})` : tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scrollPillsRow}
    >
      {tabs.map(tab => {
        const active = tab.key === activeTab;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onSelect(tab.key)}
            style={[
              styles.tabPill,
              active &&
                (softActiveStyle ? styles.tabPillSoftActive : styles.tabPillSolidActive),
            ]}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
          >
            <Text
              style={[
                styles.tabPillText,
                active &&
                  (softActiveStyle
                    ? styles.tabPillSoftActiveText
                    : styles.tabPillSolidActiveText),
              ]}
            >
              {tab.count !== undefined ? `${tab.label} (${tab.count})` : tab.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function SupplierOrdersBottomNav() {
  const router = useRouter();
  const handleNavigate = (section: string) => {
    if (section === 'orders') {
      router.replace({ pathname: '/supplier/[section]', params: { section: 'orders' } } as any);
      return;
    }
    if (section === 'home') {
      router.replace('/workspace?role=SUPPLIER' as any);
      return;
    }
    router.push({ pathname: '/supplier/[section]', params: { section } } as any);
  };
  return <AppBottomNav role="SUPPLIER" activeSection="orders" onNavigate={handleNavigate} />;
}

const styles = StyleSheet.create({
  headerWrapper: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1EFF6',
  },
  topBar: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    justifyContent: 'flex-end',
    backgroundColor: '#FFFFFF',
  },
  topBarInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  brandText: { fontSize: 21, fontWeight: '900', letterSpacing: 0.4 },
  brandDark: { color: '#111827' },
  brandPurple: { color: SUPPLIER_PURPLE },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: 1,
    right: 0,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: SUPPLIER_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },

  subHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 4,
    paddingBottom: 12,
    width: '100%',
    maxWidth: 840,
    alignSelf: 'center',
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  backBtnPill: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
  },
  titleBlock: { flex: 1, gap: 2 },
  pageTitle: { fontSize: 21, fontWeight: '800', color: '#111827', letterSpacing: -0.2 },
  pageSubtitle: { fontSize: 13, lineHeight: 18, color: '#6B7280' },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchBox: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#111827',
    paddingVertical: 8,
  },
  filterBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBtnTinted: {
    backgroundColor: SUPPLIER_LIGHT_PURPLE,
    borderColor: '#E4D8FC',
  },
  filterActiveDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: SUPPLIER_PURPLE,
  },

  scrollPillsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  equalTabsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  equalTabPill: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE9F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillSolidActive: {
    backgroundColor: SUPPLIER_PURPLE,
    borderColor: SUPPLIER_PURPLE,
  },
  tabPillSoftActive: {
    backgroundColor: '#EBE2FC',
    borderColor: '#D6C4FA',
  },
  tabPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#4B5563',
  },
  tabPillSolidActiveText: { color: '#FFFFFF' },
  tabPillSoftActiveText: { color: SUPPLIER_PURPLE },
});
