import { ui } from '@/theme/ui';
import { STITCHGRID_LOGO } from '@/theme/assets';
import React, { useEffect, useState, useCallback } from 'react';
import {
  Alert,
  DeviceEventEmitter,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  LayoutChangeEvent,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPost } from '@/services/api';
import { connectRealtime } from '@/services/realtime';
import type { Membership } from '@/types';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { getGuestCart } from '@/services/marketplace/cartService';

export const HEADER_PURPLE = ui.accent;


export type AppHeaderProps = {
  role?: 'BUYER' | 'SUPPLIER';
  activeSection?: string;
  isBack?: boolean;
  onBack?: () => void;
  title?: string;
  showLogo?: boolean;
  showCart?: boolean;
  onCartPress?: () => void;
  unreadCount?: number;
  onNotificationPress?: () => void;
  onProfilePress?: () => void;
  rightAction?: React.ReactNode;
  onLayout?: (event: LayoutChangeEvent) => void;
  menuOpen?: boolean;
  onMenuToggle?: (isOpen: boolean) => void;
  enableDrawer?: boolean;
  guestMode?: boolean;
  buyerHomeHeader?: boolean;
};

const BUYER_MENU: [string, string, any][] = [
  ['Home', 'home', 'home-outline'],
  ['My Requests', 'requests', 'file-document-outline'],
  ['My Offers', 'offers', 'swap-horizontal'],
  ['My Orders', 'orders', 'archive-outline'],
  ['Order Tracking', 'tracking', 'factory'],
  ['Samples', 'samples', 'hanger'],
  ['Chats', 'chat', 'message-text-outline'],
  ['Organization Settings', 'organization-settings', 'cog-outline'],
];

const SUPPLIER_MENU: [string, string, any][] = [
  ['Home', 'home', 'home-outline'],
  ['Buyer Requests', 'requests', 'format-list-bulleted'],
  ['My Offers', 'offers', 'tag-outline'],
  ['My Orders', 'orders', 'archive-outline'],
  ['Tracking', 'tracking', 'factory'],
  ['Samples', 'samples', 'hanger'],
  ['Chats', 'chat', 'message-text-outline'],
  ['My Business Profile', 'business-profile', 'account-outline'],
  ['Factory Settings', 'organization-settings', 'cog-outline'],
];

export function AppHeader({
  role = 'BUYER',
  activeSection = 'home',
  isBack = false,
  onBack,
  title,
  showLogo = true,
  showCart,
  onCartPress,
  unreadCount: propUnread,
  onNotificationPress,
  onProfilePress,
  rightAction,
  onLayout,
  menuOpen: controlledMenuOpen,
  onMenuToggle,
  enableDrawer = true,
  guestMode = false,
  buyerHomeHeader = false,
}: AppHeaderProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [detectedUnread, setDetectedUnread] = useState(0);
  const [pendingSampleCount, setPendingSampleCount] = useState(0);
  const [buyerCartCount, setBuyerCartCount] = useState(0);
  const [availableMemberships, setAvailableMemberships] = useState<Membership[]>([]);
  const [switchingRole, setSwitchingRole] = useState(false);

  useEffect(() => {
    if (guestMode) {
      setAvailableMemberships([]);
      return;
    }
    let active = true;
    apiGet<{ memberships?: Membership[] }>('/auth/me')
      .then(result => {
        if (active && Array.isArray(result?.memberships)) setAvailableMemberships(result.memberships);
      })
      .catch(() => {
        if (active) setAvailableMemberships([]);
      });
    return () => { active = false; };
  }, [role, guestMode]);

  const alternateMembership = availableMemberships.find(
    membership => membership.role === (role === 'BUYER' ? 'SUPPLIER' : 'BUYER'),
  );

  const switchWorkspace = async () => {
    if (!alternateMembership || switchingRole) return;
    setSwitchingRole(true);
    try {
      const result = await apiPost<{ accessToken: string; activeMembership: Membership }>(
        '/auth/switch-context',
        { organizationId: alternateMembership.organizationId, role: alternateMembership.role },
      );
      if (!result?.accessToken || !result.activeMembership) {
        throw new Error('The workspace could not be switched. Please try again.');
      }
      await Promise.all([
        SecureStore.setItemAsync('sg_token', result.accessToken),
        SecureStore.setItemAsync('sg_membership', JSON.stringify(result.activeMembership)),
      ]);
      connectRealtime(result.accessToken);
      setAccountMenuOpen(false);
      closeMenu();
      router.replace(result.activeMembership.role === 'SUPPLIER'
        ? '/workspace?role=SUPPLIER' as any
        : '/buyer/products' as any);
    } catch (error) {
      Alert.alert('Unable to switch workspace', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSwitchingRole(false);
    }
  };

  const isMenuOpen = controlledMenuOpen !== undefined ? controlledMenuOpen : internalMenuOpen;

  const toggleMenu = useCallback(() => {
    const next = !isMenuOpen;
    if (onMenuToggle) {
      onMenuToggle(next);
    } else {
      setInternalMenuOpen(next);
    }
  }, [isMenuOpen, onMenuToggle]);

  const closeMenu = useCallback(() => {
    if (onMenuToggle) {
      onMenuToggle(false);
    } else {
      setInternalMenuOpen(false);
    }
  }, [onMenuToggle]);

  // If unread count is not explicitly supplied, attempt to fetch count silently
  useEffect(() => {
    if (guestMode || propUnread !== undefined) return;
    let active = true;
    apiGet<any[]>('/notifications')
      .then((data) => {
        if (!active || !Array.isArray(data)) return;
        const unread = data.filter((item) => !item.readAt).length;
        setDetectedUnread(unread);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [propUnread, guestMode]);

  // Refresh unread badge periodically so new server-side notifications appear without reopening the screen.
  useEffect(() => {
    if (guestMode || propUnread !== undefined) return;
    const timer = setInterval(() => {
      apiGet<any[]>('/notifications')
        .then(data => {
          if (Array.isArray(data)) setDetectedUnread(data.filter(item => !item.readAt).length);
        })
        .catch(() => {});
    }, 60000);
    return () => clearInterval(timer);
  }, [propUnread, guestMode]);

  useEffect(() => {
    if (guestMode || propUnread !== undefined) return;
    const subscription = DeviceEventEmitter.addListener('stitchgrid:notifications-updated', () => {
      apiGet<any[]>('/notifications')
        .then(data => { if (Array.isArray(data)) setDetectedUnread(data.filter(item => !item.readAt).length); })
        .catch(() => {});
    });
    return () => subscription.remove();
  }, [propUnread, guestMode]);

  // Buyer sample badge counts only samples submitted by suppliers and awaiting buyer review.
  useEffect(() => {
    if (guestMode || role !== 'BUYER') {
      setPendingSampleCount(0);
      return;
    }
    let active = true;
    const refreshPendingSamples = () => {
      apiGet<any[]>('/samples')
        .then(data => {
          if (!active || !Array.isArray(data)) return;
          setPendingSampleCount(data.filter(sample => String(sample.status).toUpperCase() === 'DISPATCHED').length);
        })
        .catch(() => {});
    };
    refreshPendingSamples();
    const timer = setInterval(refreshPendingSamples, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [role, guestMode]);

  const refreshBuyerCartCount = useCallback(async () => {
    if (role !== 'BUYER') {
      setBuyerCartCount(0);
      return;
    }
    if (guestMode) {
      const guestItems = await getGuestCart().catch(() => []);
      setBuyerCartCount(guestItems.length);
      return;
    }
    try {
      const membershipRaw = await SecureStore.getItemAsync('sg_membership');
      const membership = membershipRaw ? JSON.parse(membershipRaw) : null;
      const organizationId = membership?.organizationId || membership?.organization?.id;
      if (!organizationId) {
        setBuyerCartCount(0);
        return;
      }
      const cart = await apiGet<{ itemCount?: number; items?: unknown[] }>(
        `/cart?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setBuyerCartCount(Number.isFinite(Number(cart?.itemCount))
        ? Math.max(0, Number(cart.itemCount))
        : Array.isArray(cart?.items) ? cart.items.length : 0);
    } catch {
      // Keep the last known badge count if a transient request fails.
    }
  }, [guestMode, role]);

  useEffect(() => {
    void refreshBuyerCartCount();
    const subscription = DeviceEventEmitter.addListener('stitchgrid:cart-updated', () => {
      void refreshBuyerCartCount();
    });
    return () => subscription.remove();
  }, [refreshBuyerCartCount]);

  useRealtimeRefresh(async () => {
    if (guestMode) return;
    if (propUnread === undefined) {
      const notifications = await apiGet<any[]>('/notifications').catch(() => []);
      if (Array.isArray(notifications)) setDetectedUnread(notifications.filter(item => !item.readAt).length);
    }
    if (role === 'BUYER') {
      const samples = await apiGet<any[]>('/samples').catch(() => []);
      if (Array.isArray(samples)) setPendingSampleCount(samples.filter(sample => String(sample.status).toUpperCase() === 'DISPATCHED').length);
      await refreshBuyerCartCount();
    }
  }, ['*']);

  const displayUnread = propUnread !== undefined ? propUnread : detectedUnread;

  const handleNotificationPress = () => {
    closeMenu();
    if (guestMode) {
      router.push('/login' as any);
      return;
    }
    if (onNotificationPress) {
      onNotificationPress();
      return;
    }
    const targetPath = role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]';
    router.push({ pathname: targetPath, params: { section: 'notifications' } } as any);
  };

  const handleProfilePress = () => {
    closeMenu();
    if (guestMode) {
      router.push('/login' as any);
      return;
    }
    if (onProfilePress) {
      onProfilePress();
      return;
    }
    if (role === 'BUYER') {
      router.push('/buyer/profile' as any);
      return;
    }
    setAccountMenuOpen(true);
  };

  const openAccountMenuItem = (section: 'organization-settings' | 'account-settings' | 'business-profile') => {
    setAccountMenuOpen(false);
    const targetPath = role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]';
    router.push({ pathname: targetPath, params: { section } } as any);
  };

  const confirmLogout = () => {
    setAccountMenuOpen(false);
    Alert.alert('Logout', 'Are you sure you want to logout from STITCHGRID?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => {
        try {
          await Promise.all([
            SecureStore.deleteItemAsync('sg_token'),
            SecureStore.deleteItemAsync('sg_user'),
            SecureStore.deleteItemAsync('sg_membership'),
          ]);
          router.replace('/' as any);
        } catch {
          Alert.alert('Logout failed', 'Please try again.');
        }
      } },
    ]);
  };

  const handleNavigate = (section: string) => {
    closeMenu();
    if (guestMode) {
      if (section === 'home') router.replace('/buyer/products?guest=1' as any);
      else router.push('/login' as any);
      return;
    }
    if (section === 'home') {
      router.replace(role === 'SUPPLIER' ? '/workspace?role=SUPPLIER' : '/workspace?role=BUYER' as any);
      return;
    }
    const targetPath = role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]';
    router.push({ pathname: targetPath, params: { section } } as any);
  };

  const menuItems = role === 'SUPPLIER' ? SUPPLIER_MENU : BUYER_MENU;

  return (
    <>
      <View
        onLayout={onLayout}
        style={[
          styles.headerContainer,
          {
            paddingTop: Math.max(insets.top, 8) + (role === 'SUPPLIER' ? 6 : role === 'BUYER' ? 16 : 0),
            minHeight: Math.max(insets.top, 8) + (role === 'SUPPLIER' ? 54 : 56) + (role === 'BUYER' ? 16 : 0),
            paddingBottom: role === 'SUPPLIER' ? 10 : 6,
          },
        ]}
      >
        {role === 'SUPPLIER' ? (
          <View style={styles.supplierHomeHeaderRow}>
            <View style={styles.supplierBrandBlock}>
              <Text style={styles.supplierBrandText} accessibilityRole="header">
                <Text style={styles.supplierBrandDark}>STITCH</Text>
                <Text style={styles.supplierBrandPurple}>GRID</Text>
              </Text>
            </View>
            <View style={styles.supplierHomeActions}>
              <Pressable
                onPress={handleNotificationPress}
                hitSlop={8}
                style={({ pressed }) => [styles.chromeIconButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={displayUnread > 0 ? `Notifications, ${displayUnread} unread` : 'Notifications'}
              >
                <MaterialCommunityIcons name="bell-outline" size={25} color={ui.accent} />
                {displayUnread > 0 && (
                  <View style={styles.supplierBadge}>
                    <Text style={styles.supplierBadgeText}>
                      {displayUnread > 99 ? '99+' : displayUnread}
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>
          </View>
        ) : (buyerHomeHeader || role === 'BUYER') && role === 'BUYER' ? (
          <View style={styles.buyerHomeHeaderRow}>
            <View style={styles.buyerBrandBlock}>
              <Text style={styles.buyerBrandText}>
                <Text style={styles.buyerBrandDark}>STITCH</Text><Text style={styles.buyerBrandPurple}>GRID</Text>
              </Text>
            </View>
            <View style={styles.buyerHomeActions}>
              <Pressable
                onPress={() => {
                  router.push(guestMode ? '/buyer/wishlist?guest=1' as any : '/buyer/wishlist' as any);
                }}
                hitSlop={8}
                style={({ pressed }) => [styles.chromeIconButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Open wishlist"
              >
                <MaterialCommunityIcons name="heart-outline" size={24} color="#111827" />
              </Pressable>
              <Pressable
                onPress={() => {
                  if (onCartPress) onCartPress();
                  else router.push('/buyer/cart' as any);
                }}
                hitSlop={8}
                style={({ pressed }) => [styles.chromeIconButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Shopping cart"
              >
                <MaterialCommunityIcons name="cart-outline" size={24} color="#111827" />
                <View pointerEvents="none" style={styles.cartCountBadge}>
                  <Text style={styles.cartCountBadgeText}>{buyerCartCount > 99 ? '99+' : buyerCartCount}</Text>
                </View>
              </Pressable>
            </View>
          </View>
        ) : <>
        {/* Left Action: Back Button OR Menu Toggle */}
        <View style={styles.leftContainer}>
          {isBack ? (
            <Pressable
              onPress={onBack || (() => router.back())}
              hitSlop={8}
              style={styles.iconButton}
              accessibilityLabel="Back"
            >
              <MaterialCommunityIcons name="arrow-left" size={22} color={ui.accent} />
            </Pressable>
          ) : role === 'SUPPLIER' ? (
            <Pressable
              onPress={toggleMenu}
              hitSlop={8}
              style={styles.iconButton}
              accessibilityLabel={isMenuOpen ? 'Close Menu' : 'Open Menu'}
            >
              <MaterialCommunityIcons
                name={isMenuOpen ? 'close' : 'menu'}
                size={22}
                color="#111827"
              />
            </Pressable>
          ) : (
            <View style={styles.iconButton} />
          )}
        </View>

        {/* Center: Brand Logo OR Page Title */}
        <View style={styles.centerContainer}>
          {showLogo ? (
            <Image
              source={STITCHGRID_LOGO}
              style={styles.logo}
              resizeMode="contain"
              accessibilityLabel="STITCHGRID"
            />
          ) : (
            <Text numberOfLines={1} style={styles.titleText}>
              {title || 'STITCHGRID'}
            </Text>
          )}
        </View>

        {/* Right Actions: Notifications & Profile/Settings */}
        <View style={styles.rightContainer}>
          {rightAction ? (
            rightAction
          ) : (
            <>
              {alternateMembership && (
                <Pressable
                  onPress={() => void switchWorkspace()}
                  disabled={switchingRole}
                  hitSlop={8}
                  style={({ pressed }) => [styles.chromeIconButton, pressed && styles.pressed, switchingRole && { opacity: 0.5 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Switch to Buyer marketplace"
                >
                  <MaterialCommunityIcons name="swap-horizontal" size={25} color={ui.accent} />
                </Pressable>
              )}

              {/* Notification Circular Button */}
              <Pressable
                onPress={handleNotificationPress}
                hitSlop={8}
                style={({ pressed }) => [styles.chromeIconButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={displayUnread > 0 ? `Notifications, ${displayUnread} unread` : 'Notifications'}
              >
                <MaterialCommunityIcons name="bell-outline" size={25} color="#111827" />
                {displayUnread > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {displayUnread > 99 ? '99+' : displayUnread}
                    </Text>
                  </View>
                )}
              </Pressable>

              {/* Profile Circular Button */}
              <Pressable
                onPress={handleProfilePress}
                hitSlop={8}
                style={({ pressed }) => [styles.chromeIconButton, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Profile and Settings"
              >
                <MaterialCommunityIcons name="account-outline" size={25} color="#111827" />
              </Pressable>





            </>
          )}
        </View>
        </>}
      </View>

      <Modal visible={accountMenuOpen} transparent animationType="fade" statusBarTranslucent onRequestClose={() => setAccountMenuOpen(false)}>
        <View style={styles.accountMenuRoot}>
          <Pressable style={styles.accountMenuBackdrop} onPress={() => setAccountMenuOpen(false)} />
          <View style={[styles.accountMenu, { top: Math.max(insets.top, 8) + 58 }]}>
            <Pressable style={styles.accountMenuItem} onPress={() => openAccountMenuItem(role === 'SUPPLIER' ? 'business-profile' : 'organization-settings')}>
              <MaterialCommunityIcons name="account-outline" size={21} color="#667085" />
              <Text style={styles.accountMenuText}>My Profile</Text>
            </Pressable>
            <View style={styles.accountMenuDivider} />
            <Pressable style={styles.accountMenuItem} onPress={() => openAccountMenuItem('account-settings')}>
              <MaterialCommunityIcons name="cog-outline" size={21} color="#667085" />
              <Text style={styles.accountMenuText}>Account Settings</Text>
            </Pressable>
            <View style={styles.accountMenuDivider} />
            <Pressable style={styles.accountMenuItem} onPress={confirmLogout}>
              <MaterialCommunityIcons name="logout" size={21} color="#DC2626" />
              <Text style={[styles.accountMenuText, styles.accountMenuLogout]}>Logout</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Drawer Overlay Menu */}
      {enableDrawer && role === 'SUPPLIER' && isMenuOpen && (
        <Modal
          visible={isMenuOpen}
          transparent
          animationType="fade"
          onRequestClose={closeMenu}
        >
          <View style={styles.modalOverlay}>
            <Pressable style={styles.backdrop} onPress={closeMenu} />
            <View
              style={[
                styles.drawerCard,
                {
                  top: Math.max(insets.top, 8) + 60,
                  maxHeight: '75%',
                },
              ]}
            >
              <View style={styles.drawerHeader}>
                <Text style={styles.drawerRoleTitle}>
                  {role === 'SUPPLIER' ? 'Manufacturer Workspace' : 'Buyer Brand Workspace'}
                </Text>
                <Pressable onPress={closeMenu} accessibilityRole="button" accessibilityLabel="Close navigation menu" style={styles.drawerClose}>
                  <MaterialCommunityIcons name="close" size={20} color="#68727F" />
                </Pressable>
              </View>

              <View style={styles.drawerDivider} />

              <ScrollView style={styles.drawerScroll} showsVerticalScrollIndicator={false}>
              {menuItems.map(([label, sectionKey, iconName]) => {
                const isActive = activeSection === sectionKey;
                return (
                  <Pressable
                    key={sectionKey}
                    onPress={() => handleNavigate(sectionKey)}
                    style={[styles.drawerItem, isActive && styles.drawerItemActive]}
                  >
                    <MaterialCommunityIcons
                      name={iconName}
                      size={20}
                      color={isActive ? '#FFFFFF' : '#556170'}
                      style={{ marginRight: 12 }}
                    />
                    <Text
                      style={[
                        styles.drawerItemText,
                        isActive && styles.drawerItemTextActive,
                      ]}
                    >
                      {label}
                    </Text>

                    {isActive && (
                      <MaterialCommunityIcons
                        name="check"
                        size={16}
                        color="#FFFFFF"
                        style={{ marginLeft: 'auto' }}
                      />
                    )}
                  </Pressable>
                );
              })}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    minHeight: 56,
    backgroundColor: ui.surface,
    borderBottomWidth: 1,
    borderBottomColor: ui.border,
    paddingHorizontal: 15,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0,
        shadowRadius: 3,
      },
      android: {
        elevation: 0,
      },
    }),
  },
  supplierHomeHeaderRow: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  supplierBrandBlock: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  supplierBrandText: {
    fontSize: 21,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  supplierBrandDark: {
    color: '#111827',
  },
  supplierBrandPurple: {
    color: ui.accent,
  },
  supplierBadge: {
    position: 'absolute',
    top: 1,
    right: 0,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: ui.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  supplierBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  supplierBackButton: {
    width: 36,
    height: 44,
    marginRight: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supplierHeaderSpacer: {
    flex: 1,
  },
  supplierHomeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  buyerHomeHeaderRow: {
    flex: 1,
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  buyerBrandBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  buyerBrandText: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  buyerBrandDark: {
    color: '#17133B',
  },
  buyerBrandPurple: {
    color: '#5B13EC',
  },
  buyerBrandTagline: {
    marginTop: -1,
    fontSize: 7,
    fontWeight: '500',
    letterSpacing: 0.15,
    color: '#596273',
  },
  buyerHomeLogo: {
    width: 190,
    maxWidth: '68%',
    height: 44,
    alignSelf: 'flex-start',
  },
  buyerHomeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leftContainer: {
    width: 48,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  iconButton: {
    width: 48, height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  logo: {
    width: '100%',
    maxWidth: 145,
    height: 35,
  },
  titleText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C2430',
  },
  rightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chromeIconButton: {
    width: 40,
    height: 48,
    borderRadius: 12,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  circleButton: {
    width: 48, height: 48,
    borderRadius: 22,
    backgroundColor: ui.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#ECE5F9',
  },
  cartCountBadge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: '#7C3AED',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCountBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E11D48',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: ui.surface,
  },
  badgeText: {
    color: ui.surface,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  accountMenuRoot: { flex: 1 },
  accountMenuBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'transparent' },
  accountMenu: {
    position: 'absolute', right: 14, width: '85%', maxWidth: 250, backgroundColor: ui.surface,
    borderRadius: 20, borderWidth: 1, borderColor: '#E9EBF0', paddingVertical: 8,
    paddingHorizontal: 8, shadowColor: '#1E1B4B', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0, shadowRadius: 18, elevation: 0,
  },
  accountMenuItem: { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 12 },
  accountMenuText: { color: ui.ink, fontSize: 15, fontWeight: '600' },
  accountMenuLogout: { color: '#DC2626' },
  accountMenuDivider: { height: 1, backgroundColor: '#EEF0F3', marginHorizontal: 8 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  drawerCard: {
    position: 'absolute',
    left: 14,
    width: '88%',
    maxWidth: 275,
    backgroundColor: ui.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E9EBF0',
    paddingVertical: 14,
    paddingHorizontal: 10,
    shadowColor: '#1E1B4B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0,
    shadowRadius: 20,
    elevation: 0,
  },
  pressed: { opacity: 0.68 },
  drawerScroll: { flexShrink: 1 },
  drawerClose: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  drawerRoleTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: HEADER_PURPLE,
    letterSpacing: 0.4,
  },
  drawerDivider: {
    height: 1,
    backgroundColor: '#F0F2F6',
    marginVertical: 6,
    marginHorizontal: 6,
  },
  sampleCountBadge: {
    marginLeft: 'auto',
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: '#E11D48',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleCountBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    marginVertical: 2,
    minHeight: 48,
  },
  drawerItemActive: {
    backgroundColor: HEADER_PURPLE,
  },
  drawerItemText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#384250',
  },
  drawerItemTextActive: {
    color: ui.surface,
    fontWeight: '700',
  },
});