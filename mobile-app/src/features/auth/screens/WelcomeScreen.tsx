import React from 'react';
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STITCHGRID_LOGO } from '@/theme/assets';

const WELCOME_BG = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486784/stitchgrid/static/frontend/frontend/auth/welcome-bg.jpg" };
const CARD_FABRICS = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486786/stitchgrid/static/frontend/frontend/auth/welcome-fabrics.jpg" };
const CARD_SHIRTS = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486788/stitchgrid/static/frontend/frontend/auth/welcome-shirts.jpg" };
const CARD_SEWING = { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486787/stitchgrid/static/frontend/frontend/auth/welcome-sewing.jpg" };

export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 740;
  const stageWidth = Math.min(width - 28, 380);
  const sideCardSize = Math.round(stageWidth * (compact ? 0.30 : 0.32));
  const centerCardWidth = Math.round(stageWidth * (compact ? 0.36 : 0.38));
  const centerCardHeight = Math.round(centerCardWidth * 1.24);

  return (
    <ImageBackground source={WELCOME_BG} style={styles.screen} imageStyle={styles.bgImage} resizeMode="cover">
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top, 14) + (compact ? 4 : 12),
            paddingBottom: Math.max(insets.bottom, 16) + (compact ? 14 : 24),
          },
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.container, { maxWidth: 420 }]}>
          <Image
            source={STITCHGRID_LOGO}
            style={[styles.logo, compact && { height: 50, marginBottom: 10 }]}
            resizeMode="contain"
            accessibilityLabel="STITCHGRID - The Garment Manufacturing Network"
          />

          <View style={[styles.collageStage, { width: stageWidth, height: centerCardHeight + 18 }]}>
            <View style={styles.sparkLeft}>
              <View style={[styles.sparkLine, { transform: [{ rotate: '48deg' }] }]} />
              <View style={[styles.sparkLine, { transform: [{ rotate: '22deg' }], marginTop: 4, marginLeft: 5 }]} />
              <View style={[styles.sparkLine, { transform: [{ rotate: '-6deg' }], marginTop: 4, marginLeft: 2 }]} />
            </View>
            <View style={styles.sparkRight}>
              <View style={[styles.sparkLine, { transform: [{ rotate: '-42deg' }] }]} />
              <View style={[styles.sparkLine, { transform: [{ rotate: '-18deg' }], marginTop: 4, marginRight: 5 }]} />
              <View style={[styles.sparkLine, { transform: [{ rotate: '8deg' }], marginTop: 4, marginRight: 2 }]} />
            </View>

            <View style={[styles.cardLeft, { width: sideCardSize, height: sideCardSize }]}>
              <Image source={CARD_FABRICS} style={styles.cardImage} resizeMode="cover" />
            </View>

            <View style={[styles.cardRight, { width: sideCardSize, height: sideCardSize }]}>
              <Image source={CARD_SEWING} style={styles.cardImage} resizeMode="cover" />
            </View>

            <View style={[styles.cardCenter, { width: centerCardWidth, height: centerCardHeight }]}>
              <Image source={CARD_SHIRTS} style={styles.cardImage} resizeMode="cover" />
            </View>
          </View>

          <View style={[styles.headlineBlock, compact && { marginTop: 10 }]}>
            <Text style={[styles.headlineDark, compact && { fontSize: 21, lineHeight: 27 }]}>
              The Operating Network for
            </Text>
            <View style={styles.headlinePurpleWrap}>
              <Text style={[styles.headlinePurple, compact && { fontSize: 21, lineHeight: 27 }]}>
                Garment Manufacturing
              </Text>
              <View style={styles.brushUnderline} />
            </View>
          </View>

          <Text style={[styles.subtitle, compact && { fontSize: 12.5, lineHeight: 18, marginTop: 8 }]}>
            Connect with verified manufacturers, discover suppliers, manage RFQs, samples, orders and payments — all in one network.
          </Text>

          <View style={[styles.actionsBlock, compact && { marginTop: 16, gap: 10 }]}>
            <Pressable
              style={({ pressed }) => [styles.primaryBtn, compact && styles.primaryBtnCompact, pressed && styles.pressed]}
              onPress={() => router.replace('/buyer/products?guest=1' as any)}
              accessibilityRole="button"
              accessibilityLabel="Continue as a guest and browse products"
            >
              <View style={styles.primaryBtnTopRow}>
                <MaterialCommunityIcons name="account-outline" size={23} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>Continue</Text>
                <MaterialCommunityIcons name="arrow-right" size={23} color="#FFFFFF" />
              </View>
            </Pressable>

            <Pressable
              style={({ pressed }) => [styles.secondaryBtn, compact && styles.secondaryBtnCompact, pressed && styles.pressed]}
              onPress={() => router.push('/login' as any)}
              accessibilityRole="button"
              accessibilityLabel="Already have an account? Login to continue"
            >
              <MaterialCommunityIcons name="lock-outline" size={21} color="#D68B0E" />
              <View style={styles.secondaryBtnCopy}>
                <Text style={styles.secondaryBtnText}>Already have an account?</Text>
              </View>
            </Pressable>

            <Pressable
              style={styles.registerLinkRow}
              onPress={() => router.push('/account-type' as any)}
              accessibilityRole="link"
              accessibilityLabel="New to STITCHGRID? Register Organization"
            >
              <Text style={styles.registerIntro}>New to STITCHGRID?</Text>
              <Text style={styles.registerLink}>Register Organization</Text>
              <MaterialCommunityIcons name="arrow-right" size={22} color="#D68B0E" />
            </Pressable>
          </View>

          <View style={[styles.trustRow, compact && { marginTop: 18 }]}>
            <View style={styles.trustItem}>
              <View style={[styles.trustIconBox, styles.trustMint]}>
                <MaterialCommunityIcons name="shield-check-outline" size={20} color="#008F55" />
              </View>
              <Text style={styles.trustLabel}>Verified{'\n'}Suppliers</Text>
            </View>
            <View style={styles.trustDivider} />
            <View style={styles.trustItem}>
              <View style={[styles.trustIconBox, styles.trustLavender]}>
                <MaterialCommunityIcons name="layers" size={20} color="#D68B0E" />
              </View>
              <Text style={styles.trustLabel}>Secure{'\n'}Transactions</Text>
            </View>
            <View style={styles.trustDivider} />
            <View style={styles.trustItem}>
              <View style={[styles.trustIconBox, styles.trustMint]}>
                <MaterialCommunityIcons name="lan" size={20} color="#008F55" />
              </View>
              <Text style={styles.trustLabel}>End-to-End{'\n'}Manufacturing</Text>
            </View>
          </View>

          <View style={[styles.socialPill, compact && { marginTop: 14 }]}>
            <View style={styles.avatarRow}>
              <View style={[styles.avatarCircle, { backgroundColor: '#FDE68A' }]}>
                <MaterialCommunityIcons name="account" size={15} color="#92400E" />
              </View>
              <View style={[styles.avatarCircle, styles.avatarOverlap, { backgroundColor: '#F8E0C8' }]}>
                <MaterialCommunityIcons name="account" size={15} color="#D68B0E" />
              </View>
              <View style={[styles.avatarCircle, styles.avatarOverlap, { backgroundColor: '#BAE6FD' }]}>
                <MaterialCommunityIcons name="account" size={15} color="#075985" />
              </View>
            </View>
            <Text style={styles.socialText}>
              <Text style={styles.socialCount}>500+ </Text>
              Active Members
            </Text>
          </View>

        </View>
      </ScrollView>
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  bgImage: { width: '100%', height: '100%' },
  scrollContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  container: { width: '100%', alignItems: 'center' },
  logo: { width: '76%', maxWidth: 260, height: 58, marginBottom: 14 },
  collageStage: { position: 'relative', alignItems: 'center', justifyContent: 'center', marginVertical: 4 },
  sparkLeft: { position: 'absolute', left: 10, top: 8, zIndex: 4 },
  sparkRight: { position: 'absolute', right: 10, top: 10, zIndex: 4, alignItems: 'flex-end' },
  sparkLine: { width: 12, height: 2.2, borderRadius: 2, backgroundColor: '#D68B0E' },
  cardLeft: {
    position: 'absolute',
    left: 6,
    top: 22,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#FDFCF8',
    overflow: 'hidden',
    transform: [{ rotate: '-8deg' }],
    shadowColor: '#17181C',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    zIndex: 1,
  },
  cardRight: {
    position: 'absolute',
    right: 6,
    top: 24,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#FDFCF8',
    overflow: 'hidden',
    transform: [{ rotate: '7deg' }],
    shadowColor: '#17181C',
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
    zIndex: 1,
  },
  cardCenter: {
    borderRadius: 18,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    backgroundColor: '#FDFCF8',
    overflow: 'hidden',
    transform: [{ rotate: '-1.5deg' }],
    shadowColor: '#17181C',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    zIndex: 3,
  },
  cardImage: { width: '100%', height: '100%' },
  headlineBlock: { marginTop: 14, alignItems: 'center' },
  headlineDark: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: '#17181C', textAlign: 'center', letterSpacing: -0.4 },
  headlinePurpleWrap: { alignItems: 'center' },
  headlinePurple: { fontSize: 24, lineHeight: 30, fontWeight: '800', color: '#D68B0E', textAlign: 'center', letterSpacing: -0.4 },
  brushUnderline: { width: 128, height: 4, borderRadius: 999, backgroundColor: '#D68B0E', alignSelf: 'flex-end', marginRight: 6, marginTop: 2, transform: [{ rotate: '-1.2deg' }], opacity: 0.85 },
  subtitle: { marginTop: 10, fontSize: 13.5, lineHeight: 20, color: '#3F3D39', textAlign: 'center', maxWidth: 332 },
  actionsBlock: { width: '92%', alignSelf: 'center', marginTop: 22, gap: 12 },
  primaryBtn: {
    position: 'relative',
    width: '100%',
    minHeight: 58,
    borderRadius: 999,
    backgroundColor: '#D68B0E',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    paddingVertical: 9,
    shadowColor: '#D68B0E',
    shadowOpacity: 0.28,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  primaryBtnCompact: { minHeight: 56, paddingVertical: 7 },
  primaryBtnTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  primaryBtnText: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  secondaryBtn: {
    width: '100%',
    minHeight: 58,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderWidth: 1.5,
    borderColor: '#D68B0E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  secondaryBtnCompact: { minHeight: 54 },
  secondaryBtnCopy: { alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontSize: 15.5, lineHeight: 20, fontWeight: '800', color: '#D68B0E' },
  registerLinkRow: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, flexWrap: 'wrap', paddingHorizontal: 2 },
  registerIntro: { fontSize: 11.5, color: '#3F3D39', fontWeight: '500' },
  registerLink: { fontSize: 11.5, color: '#D68B0E', fontWeight: '800' },
  pressed: { opacity: 0.86, transform: [{ scale: 0.99 }] },
  trustRow: { width: '100%', marginTop: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  trustItem: { flex: 1, alignItems: 'center', gap: 6 },
  trustIconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  trustMint: { backgroundColor: '#E8F6EF' },
  trustLavender: { backgroundColor: '#FDFCF8' },
  trustLabel: { fontSize: 11, lineHeight: 14, fontWeight: '600', color: '#17181C', textAlign: 'center' },
  trustDivider: { width: 1, height: 34, backgroundColor: '#E9DCCB' },
  socialPill: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FDFCF8',
    borderWidth: 1,
    borderColor: '#F8E0C8',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  avatarRow: { flexDirection: 'row', alignItems: 'center' },
  avatarCircle: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  avatarOverlap: { marginLeft: -7 },
  socialText: { fontSize: 13, fontWeight: '600', color: '#17181C' },
  socialCount: { fontWeight: '800', color: '#D68B0E' },
  footerRow: { marginTop: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  footerText: { fontSize: 12.5, fontWeight: '500', color: '#3F3D39' },
});
