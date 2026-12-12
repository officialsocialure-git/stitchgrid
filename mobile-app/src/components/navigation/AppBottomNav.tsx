import React, { memo } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppBadges } from '@/contexts/RealtimeContext';
import { ui } from '@/theme/ui';

type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];
type Tab = { section: string; label: string; icon: IconName; selectedIcon: IconName };

const BUYER_TABS: Tab[] = [
  { section: 'home', label: 'Home', icon: 'home-outline', selectedIcon: 'home' },
  { section: 'categories', label: 'Categories', icon: 'view-grid-outline', selectedIcon: 'view-grid' },
  { section: 'orders', label: 'Orders', icon: 'package-variant-closed', selectedIcon: 'package-variant' },
  { section: 'chat', label: 'Chats', icon: 'message-text-outline', selectedIcon: 'message-text' },
  { section: 'profile', label: 'Profile', icon: 'account-outline', selectedIcon: 'account' },
];

const SUPPLIER_TABS: Tab[] = [
  { section: 'home', label: 'Home', icon: 'home-outline', selectedIcon: 'home' },
  { section: 'offers', label: 'My Offers', icon: 'tag-outline', selectedIcon: 'tag' },
  { section: 'orders', label: 'Orders', icon: 'package-variant-closed', selectedIcon: 'package-variant' },
  { section: 'chat', label: 'Chats', icon: 'message-text-outline', selectedIcon: 'message-text' },
  { section: 'business-profile', label: 'Profile', icon: 'account-outline', selectedIcon: 'account' },
];

type Props = {
  role: 'BUYER' | 'SUPPLIER';
  activeSection: string;
  onNavigate: (section: string) => void;
  onLayout?: (event: LayoutChangeEvent) => void;
  guestMode?: boolean;
};

export const AppBottomNav = memo(function AppBottomNav({ role, activeSection, onNavigate, onLayout, guestMode = false }: Props) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { buyerOrderBadgeCount, supplierBadgeCount, activeRole } = useAppBadges();
  const profileBadgeCount = guestMode
    ? 0
    : activeRole && activeRole !== role
      ? 0
      : role === 'SUPPLIER'
        ? supplierBadgeCount
        : buyerOrderBadgeCount;

  const tabs = role === 'SUPPLIER' ? SUPPLIER_TABS : BUYER_TABS;
  const active = role === 'BUYER'
    ? activeSection === 'tracking' || activeSection === 'samples' || activeSection === 'payments' ? 'orders'
      : activeSection === 'profile' || activeSection === 'account-settings' || activeSection === 'organization-settings' ? 'profile'
        : activeSection === 'offers' || activeSection === 'requests' || activeSection === 'rfq' || activeSection === 'cart' ? 'home'
          : activeSection
    : activeSection === 'offers' ? 'offers'
      : activeSection === 'tracking' || activeSection === 'samples' || activeSection === 'payments' ? 'orders'
        : activeSection === 'profile' || activeSection === 'account-settings' || activeSection === 'organization-settings' ? 'business-profile'
          : activeSection;

  const handleTabPress = (section: string) => {
    if (role === 'BUYER' && section === 'categories') {
      if (activeSection !== 'categories') {
        router.push((guestMode ? '/buyer/categories?guest=1' : '/buyer/categories') as any);
      }
      return;
    }
    if (guestMode && section !== 'home') {
      router.push('/login' as any);
      return;
    }
    if (role === 'BUYER' && section === 'profile') {
      router.push('/buyer/profile' as any);
      return;
    }
    onNavigate(section);
  };

  return (
    <View onLayout={onLayout} style={[styles.shell, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <View style={styles.bar} accessibilityRole="tablist">
        {tabs.map(tab => {
          const selected = tab.section === active;
          return (
            <Pressable
              key={tab.section}
              onPress={() => handleTabPress(tab.section)}
              accessibilityRole="tab"
              accessibilityLabel={
                (tab.section === 'profile' || tab.section === 'business-profile') && profileBadgeCount > 0
                  ? `${tab.label}, ${profileBadgeCount > 99 ? '99 plus' : profileBadgeCount} pending updates`
                  : tab.label
              }
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.tab,
                pressed && styles.pressed,
              ]}
            >
              <>
                <View style={styles.iconWrap}>
                  <MaterialCommunityIcons
                    name={selected ? tab.selectedIcon : tab.icon}
                    size={25}
                    color={selected ? ui.accent : '#252B36'}
                    accessible={false}
                  />
                  {(tab.section === 'profile' || tab.section === 'business-profile') && profileBadgeCount > 0 ? (
                    <View style={styles.profileBadge}>
                      <Text style={styles.profileBadgeText}>{profileBadgeCount > 99 ? '99+' : profileBadgeCount}</Text>
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} style={[styles.label, selected && styles.selectedLabel]}>
                  {tab.label}
                </Text>
              </>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  shell: {
    backgroundColor: '#FFFFFF',
    borderTopColor: '#E8E8EE',
    borderTopWidth: 1,
    width: '100%',
    shadowColor: '#111827',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
  },
  bar: {
    flexDirection: 'row',
    paddingTop: 9,
    paddingHorizontal: 5,
    minHeight: 82,
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
  },
  tab: {
    flex: 1,
    minWidth: 0,
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  rfqTab: { marginTop: -23, justifyContent: 'flex-start', gap: 3, zIndex: 2 },
  rfqButton: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: ui.accent,
    borderWidth: 5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: ui.accent,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.24,
    shadowRadius: 9,
    elevation: 8,
  },
  rfqLabel: { color: ui.accent, fontSize: 12, lineHeight: 16, fontWeight: '800', textAlign: 'center' },
  iconWrap: { position: 'relative', width: 32, height: 29, alignItems: 'center', justifyContent: 'center' },
  profileBadge: { position: 'absolute', top: -5, right: -10, minWidth: 17, height: 17, paddingHorizontal: 4, borderRadius: 9, backgroundColor: ui.accent, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  profileBadgeText: { color: '#FFFFFF', fontSize: 9, lineHeight: 12, fontWeight: '800', textAlign: 'center' },
  label: { color: '#303746', fontSize: 12, lineHeight: 16, fontWeight: '500', textAlign: 'center' },
  selectedLabel: { color: ui.accent, fontWeight: '700' },
  pressed: { opacity: 0.62 },
});
