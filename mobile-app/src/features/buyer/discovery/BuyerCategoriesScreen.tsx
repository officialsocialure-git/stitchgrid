import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
  CATEGORY_MODULE_SCREENS,
  type CategoryActionTarget,
  type CategoryScreenConfig,
  type CategoryScreenKey,
  type CategorySectionBlock,
  type CategoryTileItem,
} from '@/constants/categoryModuleConfig';
import {
  fetchCategoryHubSummary,
  fetchSuppliersByCapability,
} from '@/services/marketplace/categoryService';
import type { CategoryHubSummaryResponse } from '@/types';

const SIDEBAR_WIDTH = 82;
const BRAND_PURPLE = '#5B13EC';
const SCREEN_BG = '#FFFFFF';
const SIDEBAR_BG = '#F8F7FC';
const CARD_TINT = '#F7F5FB';
const BORDER_TINT = '#EDE9FE';

type ServiceModalState = {
  title: string;
  subtitle: string;
  searchTerm: string;
  businessCategory?: string;
} | null;

type Props = {
  initialTab?: string;
  guestMode?: boolean;
};

function resolveValidTab(tab?: string): CategoryScreenKey {
  if (!tab) return 'all-categories';
  const match = CATEGORY_MODULE_SCREENS.find(item => item.key === tab);
  return match ? match.key : 'all-categories';
}

function formatListingLabel(count: number | undefined): string | null {
  if (typeof count !== 'number' || Number.isNaN(count)) return null;
  if (count === 0) return 'Custom Sourcing';
  return count === 1 ? '1 listing' : `${count} listings`;
}

export default function BuyerCategoriesScreen({ initialTab, guestMode = false }: Props) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const rightScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [activeKey, setActiveKey] = useState<CategoryScreenKey>(() => resolveValidTab(initialTab));
  const [tabHistory, setTabHistory] = useState<CategoryScreenKey[]>([]);
  const [summary, setSummary] = useState<CategoryHubSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeService, setActiveService] = useState<ServiceModalState>(null);
  const [serviceSuppliers, setServiceSuppliers] = useState<any[]>([]);
  const [serviceLoading, setServiceLoading] = useState(false);
  const [serviceError, setServiceError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTab) {
      const next = resolveValidTab(initialTab);
      setActiveKey(next);
    }
  }, [initialTab]);

  const loadSummary = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const data = await fetchCategoryHubSummary();
      setSummary(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load category data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSummary(false);
  }, [loadSummary]);

  const activeConfig: CategoryScreenConfig = useMemo(
    () => CATEGORY_MODULE_SCREENS.find(s => s.key === activeKey) || CATEGORY_MODULE_SCREENS[0],
    [activeKey],
  );

  const loadServiceSuppliers = useCallback(async (searchTerm: string) => {
    setServiceLoading(true);
    setServiceError(null);
    try {
      const rows = await fetchSuppliersByCapability(searchTerm);
      setServiceSuppliers(rows);
    } catch (err: any) {
      setServiceSuppliers([]);
      setServiceError(err?.message || 'Unable to load matching suppliers');
    } finally {
      setServiceLoading(false);
    }
  }, []);

  const handleSelectTab = useCallback(
    (nextKey: CategoryScreenKey) => {
      if (nextKey === activeKey) return;
      setTabHistory(prev => [...prev.slice(-10), activeKey]);
      setActiveKey(nextKey);
      rightScrollRef.current?.scrollTo({ y: 0, animated: false });
    },
    [activeKey],
  );

  const handleBackPress = useCallback(() => {
    if (tabHistory.length > 0) {
      const prevTab = tabHistory[tabHistory.length - 1];
      setTabHistory(prev => prev.slice(0, -1));
      setActiveKey(prevTab);
      rightScrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    setActiveKey('all-categories');
  }, [router, tabHistory]);

  const handleAction = useCallback(
    (action: CategoryActionTarget) => {
      if (action.type === 'tab') {
        handleSelectTab(action.tab);
        return;
      }

      if (action.type === 'products') {
        const nextParams: Record<string, string> = {
          ...action.params,
          ...(guestMode ? { guest: '1' } : {}),
        };
        router.push({ pathname: '/buyer/products', params: nextParams } as any);
        return;
      }

      if (action.type === 'rfq') {
        if (guestMode) {
          router.push('/login' as any);
          return;
        }
        router.push({
          pathname: '/buyer/post-rfq',
          params: {
            productCategory: action.category,
            productName: action.productName,
          },
        } as any);
        return;
      }

      if (action.type === 'service_modal') {
        setActiveService({
          title: action.title,
          subtitle: action.subtitle,
          searchTerm: action.searchTerm,
          businessCategory: action.businessCategory,
        });
        loadServiceSuppliers(action.searchTerm);
      }
    },
    [guestMode, handleSelectTab, loadServiceSuppliers, router],
  );

  // Responsive column calculations based on right pane width
  const rightPaneWidth = Math.max(240, width - SIDEBAR_WIDTH);
  const contentHorizontalPad = 24; // 12px * 2
  const innerWidth = rightPaneWidth - contentHorizontalPad;
  const grid3ItemWidth = Math.floor((innerWidth - 16) / 3);
  const grid4ItemWidth = Math.floor((innerWidth - 21) / 4);
  const segmentCardWidth = Math.floor((innerWidth - 10) / 2);

  const activeCategoryLiveCount = useMemo(() => {
    if (!summary) return undefined;
    if (activeConfig.countCategoryKey) {
      return summary.productCounts[activeConfig.countCategoryKey] ?? 0;
    }
    if (activeConfig.key === 'all-categories') {
      return summary.productCounts.total;
    }
    if (activeConfig.key === 'manufacturing') {
      return summary.supplierCounts.total;
    }
    return undefined;
  }, [activeConfig, summary]);

  const renderSectionMeta = (sectionIndex: number) => {
    if (sectionIndex !== 0 || typeof activeCategoryLiveCount !== 'number') return null;
    if (activeConfig.key === 'manufacturing') {
      return (
        <Text style={styles.sectionMetaText}>
          {activeCategoryLiveCount} verified partners
        </Text>
      );
    }
    const label = formatListingLabel(activeCategoryLiveCount);
    return label ? <Text style={styles.sectionMetaText}>{label}</Text> : null;
  };

  const renderTileCard = (
    item: CategoryTileItem,
    section: CategorySectionBlock,
  ) => {
    if (section.layout === 'segment2x2') {
      return (
        <Pressable
          key={item.id}
          onPress={() => handleAction(item.action)}
          style={({ pressed }) => [
            styles.segmentCard,
            { width: segmentCardWidth },
            pressed && styles.pressedCard,
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Explore ${item.label}`}
        >
          <View style={styles.segmentTextCol}>
            <Text style={styles.segmentTitle} numberOfLines={2}>
              {item.label}
            </Text>
            <View style={styles.segmentExploreRow}>
              <Text style={styles.segmentExploreText}>Explore</Text>
              <MaterialCommunityIcons name="arrow-right" size={12} color={BRAND_PURPLE} />
            </View>
          </View>
          {item.image ? (
            <Image
              source={item.image}
              style={styles.segmentImage}
              resizeMode="cover"
            />
          ) : null}
        </Pressable>
      );
    }

    if (section.layout === 'iconRow4' || section.layout === 'infoRow4') {
      const isInfo = section.layout === 'infoRow4';
      return (
        <Pressable
          key={item.id}
          onPress={() => handleAction(item.action)}
          style={({ pressed }) => [
            isInfo ? styles.infoRowCard : styles.iconRowCard,
            { width: grid4ItemWidth },
            pressed && styles.pressedCard,
          ]}
          accessibilityRole="button"
          accessibilityLabel={item.label}
        >
          <View style={isInfo ? styles.infoIconCircle : styles.iconRowCircle}>
            <MaterialCommunityIcons
              name={(item.icon as any) || 'tag-outline'}
              size={20}
              color={BRAND_PURPLE}
            />
          </View>
          <Text style={styles.grid4Label} numberOfLines={2}>
            {item.label}
          </Text>
        </Pressable>
      );
    }

    if (section.layout === 'grid3') {
      return (
        <Pressable
          key={item.id}
          onPress={() => handleAction(item.action)}
          style={({ pressed }) => [
            { width: grid3ItemWidth, alignItems: 'center' },
            pressed && styles.pressedCard,
          ]}
          accessibilityRole="button"
          accessibilityLabel={item.label}
        >
          <View style={styles.grid3ImageBox}>
            {item.image ? (
              <Image
                source={item.image}
                style={styles.fillImage}
                resizeMode="cover"
              />
            ) : (
              <MaterialCommunityIcons
                name={(item.icon as any) || 'shape-outline'}
                size={26}
                color={BRAND_PURPLE}
              />
            )}
          </View>
          <Text style={styles.grid3Label} numberOfLines={2}>
            {item.label}
          </Text>
        </Pressable>
      );
    }

    // Default: grid4
    const isPortraitSection =
      section.title === 'Shop by Collection' || section.title === 'Shop by Age';

    return (
      <Pressable
        key={item.id}
        onPress={() => handleAction(item.action)}
        style={({ pressed }) => [
          { width: grid4ItemWidth, alignItems: 'center' },
          pressed && styles.pressedCard,
        ]}
        accessibilityRole="button"
        accessibilityLabel={item.label}
      >
        <View
          style={[
            styles.grid4ImageBox,
            isPortraitSection && { aspectRatio: 0.86 },
          ]}
        >
          {item.image ? (
            <Image
              source={item.image}
              style={styles.fillImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.grid4IconInner}>
              <MaterialCommunityIcons
                name={(item.icon as any) || 'shape-outline'}
                size={22}
                color={BRAND_PURPLE}
              />
            </View>
          )}
        </View>
        <Text style={styles.grid4Label} numberOfLines={2}>
          {item.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      {/* Category Page Subheader */}
      <View style={styles.subHeader}>
        <View style={styles.subHeaderLeft}>
          {activeConfig.showBackArrow ? (
            <Pressable
              onPress={handleBackPress}
              hitSlop={10}
              style={styles.backBtn}
              accessibilityRole="button"
              accessibilityLabel="Back to previous category"
            >
              <MaterialCommunityIcons name="arrow-left" size={22} color="#111827" />
            </Pressable>
          ) : null}
          <Text style={styles.subHeaderTitle} numberOfLines={1}>
            {activeConfig.headerTitle}
          </Text>
        </View>

        <View style={styles.subHeaderRight}>
          {loading && !summary ? (
            <ActivityIndicator size="small" color={BRAND_PURPLE} style={{ marginRight: 8 }} />
          ) : null}
          <Pressable
            onPress={() =>
              router.push(
                (guestMode ? '/buyer/search?guest=1' : '/buyer/search') as any,
              )
            }
            hitSlop={10}
            style={styles.searchIconBtn}
            accessibilityRole="button"
            accessibilityLabel="Search categories and products"
          >
            <MaterialCommunityIcons name="magnify" size={23} color="#111827" />
          </Pressable>
        </View>
      </View>

      {/* Non-blocking API error banner */}
      {error ? (
        <View style={styles.errorStrip}>
          <Text style={styles.errorText} numberOfLines={1}>
            {error}
          </Text>
          <Pressable onPress={() => loadSummary(false)} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Split Category Navigation + Dynamic Content Pane */}
      <View style={styles.splitBody}>
        {/* Fixed Scrollable Left Category Rail */}
        <View style={styles.sidebarRail}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sidebarScrollContent}
          >
            {CATEGORY_MODULE_SCREENS.map(tab => {
              const isActive = tab.key === activeKey;
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => handleSelectTab(tab.key)}
                  style={[
                    styles.sidebarItem,
                    isActive && styles.sidebarItemActive,
                  ]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isActive }}
                  accessibilityLabel={tab.sidebarLabel}
                >
                  {isActive ? <View style={styles.sidebarIndicator} /> : null}
                  <View
                    style={[
                      styles.sidebarThumbBox,
                      isActive && styles.sidebarThumbBoxActive,
                      tab.key === 'all-categories' &&
                        isActive &&
                        styles.sidebarForYouActiveBox,
                    ]}
                  >
                    {tab.sidebarImage ? (
                      <Image
                        source={tab.sidebarImage}
                        style={styles.sidebarThumbImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <MaterialCommunityIcons
                        name={(tab.sidebarIcon as any) || 'view-grid-outline'}
                        size={22}
                        color={
                          tab.key === 'all-categories' && isActive
                            ? '#FFFFFF'
                            : isActive
                              ? BRAND_PURPLE
                              : '#4B5563'
                        }
                      />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.sidebarLabel,
                      isActive && styles.sidebarLabelActive,
                    ]}
                    numberOfLines={2}
                  >
                    {tab.sidebarLabel}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* Scrollable Right Content Pane */}
        <ScrollView
          ref={rightScrollRef}
          style={styles.rightPane}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadSummary(true)}
              tintColor={BRAND_PURPLE}
              colors={[BRAND_PURPLE]}
            />
          }
          contentContainerStyle={styles.rightScrollContent}
        >
          {/* Promotional Hero Banner */}
          <Pressable
            onPress={() => handleAction(activeConfig.banner.action)}
            style={({ pressed }) => [
              styles.heroBanner,
              pressed && styles.pressedCard,
            ]}
            accessibilityRole="button"
            accessibilityLabel={activeConfig.banner.ctaLabel}
          >
            <Image
              source={activeConfig.banner.image}
              style={styles.heroBannerImage}
              resizeMode="cover"
            />
            <LinearGradient
              colors={[
                'rgba(241, 234, 254, 0.98)',
                'rgba(241, 234, 254, 0.90)',
                'rgba(241, 234, 254, 0.35)',
                'rgba(241, 234, 254, 0.04)',
              ]}
              locations={[0, 0.45, 0.72, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.heroGradient}
            />
            <View style={styles.heroTextContent}>
              <Text style={styles.heroTitle} numberOfLines={3}>
                {activeConfig.banner.title}
              </Text>
              <Text style={styles.heroSubtitle} numberOfLines={2}>
                {activeConfig.banner.subtitle}
              </Text>
              <View style={styles.heroCtaPill}>
                <Text style={styles.heroCtaText}>
                  {activeConfig.banner.ctaLabel}
                </Text>
                <MaterialCommunityIcons
                  name="arrow-right"
                  size={12}
                  color="#FFFFFF"
                />
              </View>
            </View>
          </Pressable>

          {/* Dynamic Category Sections */}
          {activeConfig.sections.map((section, sectionIdx) => (
            <View key={`${activeConfig.key}-${section.title}`} style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>{section.title}</Text>
                {renderSectionMeta(sectionIdx)}
              </View>

              <View
                style={[
                  styles.sectionGrid,
                  section.layout === 'grid3' && styles.grid3Container,
                  section.layout === 'segment2x2' && styles.segmentContainer,
                  (section.layout === 'grid4' ||
                    section.layout === 'iconRow4' ||
                    section.layout === 'infoRow4') &&
                    styles.grid4Container,
                ]}
              >
                {section.items.map(item => renderTileCard(item, section))}
              </View>
            </View>
          ))}
        </ScrollView>
      </View>

      {/* Live Supplier & Service Capability Modal */}
      <Modal
        visible={Boolean(activeService)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveService(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.modalTitle}>{activeService?.title}</Text>
                <Text style={styles.modalSubtitle}>{activeService?.subtitle}</Text>
              </View>
              <Pressable
                onPress={() => setActiveService(null)}
                hitSlop={10}
                style={styles.modalCloseBtn}
                accessibilityRole="button"
                accessibilityLabel="Close service sheet"
              >
                <MaterialCommunityIcons name="close" size={20} color="#374151" />
              </Pressable>
            </View>

            <ScrollView
              style={styles.modalScroll}
              contentContainerStyle={{ paddingBottom: 14 }}
              showsVerticalScrollIndicator={false}
            >
              {serviceLoading ? (
                <View style={styles.modalStateBox}>
                  <ActivityIndicator size="small" color={BRAND_PURPLE} />
                  <Text style={styles.modalStateText}>
                    Finding verified suppliers for {activeService?.title}...
                  </Text>
                </View>
              ) : serviceError ? (
                <View style={styles.modalStateBox}>
                  <MaterialCommunityIcons name="alert-circle-outline" size={24} color="#DC2626" />
                  <Text style={styles.modalStateText}>{serviceError}</Text>
                  <Pressable
                    onPress={() =>
                      activeService && loadServiceSuppliers(activeService.searchTerm)
                    }
                    style={styles.modalRetryChip}
                  >
                    <Text style={styles.modalRetryChipText}>Try Again</Text>
                  </Pressable>
                </View>
              ) : serviceSuppliers.length === 0 ? (
                <View style={styles.modalEmptyCard}>
                  <MaterialCommunityIcons
                    name="factory"
                    size={28}
                    color={BRAND_PURPLE}
                  />
                  <Text style={styles.modalEmptyTitle}>
                    Custom Sourcing Ready
                  </Text>
                  <Text style={styles.modalEmptyDesc}>
                    Submit an RFQ for {activeService?.title} and get matched with verified STITCHGRID manufacturers.
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={styles.modalSectionCaption}>
                    Verified Matching Suppliers ({serviceSuppliers.length})
                  </Text>
                  {serviceSuppliers.slice(0, 6).map(supplier => {
                    const org = supplier?.organization || {};
                    const orgName = org.name || 'Verified STITCHGRID Supplier';
                    const location = [org.city, org.country].filter(Boolean).join(', ') || 'India';
                    const caps = Array.isArray(supplier?.capabilities)
                      ? supplier.capabilities
                          .map((c: any) => c?.serviceType)
                          .filter(Boolean)
                          .slice(0, 3)
                      : [];
                    return (
                      <View key={supplier.id || org.id || orgName} style={styles.supplierCard}>
                        <View style={styles.supplierCardTop}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.supplierName} numberOfLines={1}>
                              {orgName}
                            </Text>
                            <Text style={styles.supplierMeta} numberOfLines={1}>
                              {location}
                              {supplier?.minOrderQuantity ? ` • MOQ ${supplier.minOrderQuantity}` : ''}
                              {supplier?.leadTimeDays ? ` • ${supplier.leadTimeDays}d lead` : ''}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => {
                              const currentTitle = activeService?.title || 'Custom Sourcing';
                              const businessCat = activeService?.businessCategory || 'Manufacturing';
                              setActiveService(null);
                              if (guestMode) {
                                router.push('/login' as any);
                                return;
                              }
                              router.push({
                                pathname: '/buyer/post-rfq',
                                params: {
                                  supplierOrgId: org.id || '',
                                  supplierName: orgName,
                                  productCategory: businessCat,
                                  productName: currentTitle,
                                },
                              } as any);
                            }}
                            style={styles.supplierRfqBtn}
                          >
                            <Text style={styles.supplierRfqBtnText}>Send RFQ</Text>
                          </Pressable>
                        </View>
                        {caps.length > 0 ? (
                          <View style={styles.capChipRow}>
                            {caps.map((cap: string) => (
                              <View key={cap} style={styles.capChip}>
                                <Text style={styles.capChipText}>{cap}</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              )}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={() => {
                  const current = activeService;
                  setActiveService(null);
                  if (!current) return;
                  router.push({
                    pathname: '/buyer/products',
                    params: {
                      q: current.searchTerm,
                      ...(current.businessCategory
                        ? { businessCategory: current.businessCategory }
                        : {}),
                      ...(guestMode ? { guest: '1' } : {}),
                    },
                  } as any);
                }}
                style={styles.modalSecondaryBtn}
              >
                <Text style={styles.modalSecondaryBtnText}>Browse Catalog</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  const current = activeService;
                  setActiveService(null);
                  if (guestMode) {
                    router.push('/login' as any);
                    return;
                  }
                  if (!current) return;
                  router.push({
                    pathname: '/buyer/post-rfq',
                    params: {
                      productCategory: current.businessCategory || 'Manufacturing',
                      productName: current.title,
                    },
                  } as any);
                }}
                style={styles.modalPrimaryBtn}
              >
                <Text style={styles.modalPrimaryBtnText}>Request Quote</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: SCREEN_BG,
  },
  subHeader: {
    height: 46,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F1EEFA',
  },
  subHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  backBtn: {
    marginRight: 10,
    padding: 2,
  },
  subHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.3,
  },
  subHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchIconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 17,
  },
  errorStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    borderBottomWidth: 1,
    borderBottomColor: '#FECACA',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  errorText: {
    flex: 1,
    fontSize: 12,
    color: '#B91C1C',
    marginRight: 8,
  },
  retryBtn: {
    backgroundColor: BRAND_PURPLE,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  splitBody: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
  },
  sidebarRail: {
    width: SIDEBAR_WIDTH,
    backgroundColor: SIDEBAR_BG,
    borderRightWidth: 1,
    borderRightColor: '#EDE9FE',
  },
  sidebarScrollContent: {
    paddingVertical: 8,
    paddingBottom: 24,
  },
  sidebarItem: {
    position: 'relative',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    marginHorizontal: 4,
    marginVertical: 2,
    borderRadius: 10,
  },
  sidebarItemActive: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E9DDFE',
    shadowColor: BRAND_PURPLE,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  sidebarIndicator: {
    position: 'absolute',
    left: -4,
    top: 10,
    bottom: 10,
    width: 4,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: BRAND_PURPLE,
  },
  sidebarThumbBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EFEBF8',
  },
  sidebarThumbBoxActive: {
    borderColor: '#DDD0FB',
  },
  sidebarForYouActiveBox: {
    backgroundColor: BRAND_PURPLE,
    borderColor: BRAND_PURPLE,
  },
  sidebarThumbImage: {
    width: '100%',
    height: '100%',
  },
  sidebarLabel: {
    marginTop: 4,
    fontSize: 10,
    lineHeight: 12.5,
    fontWeight: '500',
    color: '#374151',
    textAlign: 'center',
  },
  sidebarLabelActive: {
    color: BRAND_PURPLE,
    fontWeight: '700',
  },
  rightPane: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  rightScrollContent: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 28,
  },
  heroBanner: {
    height: 126,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#EFE8FC',
    borderWidth: 1,
    borderColor: '#E6DCFA',
    position: 'relative',
    justifyContent: 'center',
  },
  heroBannerImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroGradient: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  heroTextContent: {
    width: '66%',
    paddingLeft: 12,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  heroTitle: {
    fontSize: 14.5,
    lineHeight: 18,
    fontWeight: '800',
    color: '#1A1230',
    letterSpacing: -0.2,
  },
  heroSubtitle: {
    marginTop: 3,
    fontSize: 9.5,
    lineHeight: 12.5,
    fontWeight: '500',
    color: '#4B4263',
  },
  heroCtaPill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    backgroundColor: BRAND_PURPLE,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  heroCtaText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  sectionBlock: {
    marginTop: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 9,
  },
  sectionTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.2,
  },
  sectionMetaText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#6B7280',
  },
  sectionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  grid3Container: {
    columnGap: 8,
    rowGap: 11,
  },
  grid4Container: {
    columnGap: 7,
    rowGap: 11,
  },
  segmentContainer: {
    columnGap: 10,
    rowGap: 10,
  },
  grid3ImageBox: {
    width: '100%',
    aspectRatio: 1.04,
    borderRadius: 10,
    backgroundColor: CARD_TINT,
    borderWidth: 1,
    borderColor: '#EFEBF8',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid3Label: {
    marginTop: 4,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: '#1F2937',
    textAlign: 'center',
  },
  grid4ImageBox: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
    backgroundColor: CARD_TINT,
    borderWidth: 1,
    borderColor: '#EFEBF8',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid4IconInner: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: BORDER_TINT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid4Label: {
    marginTop: 4,
    fontSize: 9.5,
    lineHeight: 12,
    fontWeight: '600',
    color: '#1F2937',
    textAlign: 'center',
  },
  fillImage: {
    width: '100%',
    height: '100%',
  },
  segmentCard: {
    height: 82,
    borderRadius: 12,
    backgroundColor: '#F5F1FC',
    borderWidth: 1,
    borderColor: '#EAE1FA',
    flexDirection: 'row',
    overflow: 'hidden',
    alignItems: 'stretch',
  },
  segmentTextCol: {
    flex: 1,
    paddingLeft: 10,
    paddingVertical: 10,
    justifyContent: 'space-between',
  },
  segmentTitle: {
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: '#111827',
  },
  segmentExploreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  segmentExploreText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: BRAND_PURPLE,
  },
  segmentImage: {
    width: '48%',
    height: '100%',
  },
  iconRowCard: {
    borderRadius: 10,
    backgroundColor: '#F8F6FE',
    borderWidth: 1,
    borderColor: '#EDE7FA',
    paddingVertical: 9,
    paddingHorizontal: 3,
    alignItems: 'center',
  },
  infoRowCard: {
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#EDE9FE',
    paddingVertical: 9,
    paddingHorizontal: 3,
    alignItems: 'center',
  },
  iconRowCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#EDE5FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F4EFFC',
    borderWidth: 1,
    borderColor: '#DDD0FB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedCard: {
    opacity: 0.78,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.48)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    maxHeight: '78%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#111827',
  },
  modalSubtitle: {
    marginTop: 2,
    fontSize: 12.5,
    color: '#6B7280',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    maxHeight: 340,
  },
  modalStateBox: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 8,
  },
  modalStateText: {
    fontSize: 13,
    color: '#4B5563',
    textAlign: 'center',
  },
  modalRetryChip: {
    marginTop: 4,
    backgroundColor: BRAND_PURPLE,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  modalRetryChipText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  modalEmptyCard: {
    backgroundColor: '#F8F5FE',
    borderWidth: 1,
    borderColor: '#E9DDFE',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    gap: 6,
  },
  modalEmptyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#111827',
  },
  modalEmptyDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#4B5563',
    textAlign: 'center',
  },
  modalSectionCaption: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  supplierCard: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  supplierCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  supplierName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#111827',
  },
  supplierMeta: {
    marginTop: 2,
    fontSize: 11.5,
    color: '#6B7280',
  },
  supplierRfqBtn: {
    backgroundColor: '#EDE9FE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  supplierRfqBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: BRAND_PURPLE,
  },
  capChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  capChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  capChipText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#374151',
  },
  modalFooter: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 10,
  },
  modalSecondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  modalSecondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: BRAND_PURPLE,
  },
  modalPrimaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    backgroundColor: BRAND_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
