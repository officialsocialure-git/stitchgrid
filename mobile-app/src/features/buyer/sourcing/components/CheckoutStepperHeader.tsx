import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const CHECKOUT_PURPLE = '#5B13EC';
export const CHECKOUT_LIGHT_PURPLE = '#F5F0FE';
export const CHECKOUT_GREEN = '#0D9448';

type Props = {
  title: string;
  currentStep: 1 | 2 | 3;
  variant?: 'cart' | 'flow';
  onBack?: () => void;
  rightLabel?: string;
  rightDisabled?: boolean;
  onRightPress?: () => void;
  guestMode?: boolean;
};

const STEPS: { id: 1 | 2 | 3; label: string }[] = [
  { id: 1, label: 'Cart' },
  { id: 2, label: 'Address' },
  { id: 3, label: 'Payment' },
];

export function CheckoutStepperHeader({
  title,
  currentStep,
  variant = 'flow',
  onBack,
  rightLabel,
  rightDisabled = false,
  onRightPress,
  guestMode = false,
}: Props) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    router.back();
  };

  return (
    <View style={[styles.wrapper, { paddingTop: insets.top }]}>
      {/* Top Brand Header */}
      {variant === 'cart' ? (
        <View style={styles.brandRow}>
          <Text style={styles.brandWordmark}>
            <Text style={styles.brandDark}>STITCH</Text>
            <Text style={styles.brandPurple}>GRID</Text>
          </Text>
          <View style={styles.brandActions}>
            <Pressable
              onPress={() =>
                router.push((guestMode ? '/buyer/search?guest=1' : '/buyer/search') as any)
              }
              hitSlop={8}
              style={styles.iconCircleBtn}
              accessibilityRole="button"
              accessibilityLabel="Search marketplace"
            >
              <MaterialCommunityIcons name="magnify" size={20} color="#111827" />
            </Pressable>
            <Pressable
              onPress={() =>
                router.push((guestMode ? '/buyer/wishlist?guest=1' : '/buyer/wishlist') as any)
              }
              hitSlop={8}
              style={styles.iconCircleBtn}
              accessibilityRole="button"
              accessibilityLabel="Saved wishlist"
            >
              <MaterialCommunityIcons name="heart-outline" size={20} color="#111827" />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.flowBrandRow}>
          <Pressable
            onPress={handleBack}
            hitSlop={10}
            style={styles.backHit}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <MaterialCommunityIcons name="arrow-left" size={20} color="#111827" />
          </Pressable>
          <Text style={styles.flowBrandWordmark}>
            <Text style={styles.brandDark}>STITCH</Text>
            <Text style={styles.brandPurple}>GRID</Text>
          </Text>
        </View>
      )}

      {/* Subheader Title Bar */}
      <View style={styles.titleRow}>
        <Pressable
          onPress={handleBack}
          hitSlop={10}
          style={styles.backHit}
          accessibilityRole="button"
          accessibilityLabel={`Back from ${title}`}
        >
          <MaterialCommunityIcons name="arrow-left" size={21} color="#111827" />
        </Pressable>
        <Text style={styles.screenTitle} numberOfLines={1}>
          {title}
        </Text>
        {rightLabel && onRightPress ? (
          <Pressable
            onPress={onRightPress}
            disabled={rightDisabled}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={rightLabel}
          >
            <Text style={[styles.rightActionText, rightDisabled && { opacity: 0.35 }]}>
              {rightLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* 3-Step Checkout Stepper */}
      <View style={styles.stepperWrap}>
        {STEPS.map((step, index) => {
          const isCompleted = step.id < currentStep;
          const isActive = step.id === currentStep;
          const connectorDone = step.id < currentStep;

          return (
            <React.Fragment key={step.id}>
              <View style={styles.stepNode}>
                <View
                  style={[
                    styles.stepCircle,
                    (isActive || isCompleted) && styles.stepCircleActive,
                  ]}
                >
                  {isCompleted ? (
                    <MaterialCommunityIcons name="check" size={13} color="#FFFFFF" />
                  ) : (
                    <Text
                      style={[
                        styles.stepNum,
                        isActive && styles.stepNumActive,
                      ]}
                    >
                      {step.id}
                    </Text>
                  )}
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    (isActive || isCompleted) && styles.stepLabelActive,
                  ]}
                >
                  {step.label}
                </Text>
              </View>
              {index < STEPS.length - 1 ? (
                <View
                  style={[
                    styles.connector,
                    connectorDone && styles.connectorActive,
                  ]}
                />
              ) : null}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

export function TrustSecurityBanner() {
  return (
    <View style={styles.trustBanner}>
      <View style={styles.trustBadge}>
        <MaterialCommunityIcons name="shield-check" size={16} color="#FFFFFF" />
      </View>
      <Text style={styles.trustText}>
        Safe and secure payments. Verified{'\n'}suppliers. Authentic B2B sourcing
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1EFF6',
  },
  brandRow: {
    height: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandWordmark: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  brandDark: {
    color: '#111827',
  },
  brandPurple: {
    color: CHECKOUT_PURPLE,
  },
  brandActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F4F4F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowBrandRow: {
    height: 42,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  flowBrandWordmark: {
    fontSize: 16.5,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  backHit: {
    padding: 2,
  },
  titleRow: {
    height: 44,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  screenTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.2,
  },
  rightActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: CHECKOUT_PURPLE,
  },
  stepperWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 6,
    paddingBottom: 10,
  },
  stepNode: {
    alignItems: 'center',
    width: 58,
  },
  stepCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: CHECKOUT_PURPLE,
  },
  stepNum: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
  },
  stepNumActive: {
    color: '#FFFFFF',
  },
  stepLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '500',
    color: '#6B7280',
  },
  stepLabelActive: {
    color: '#111827',
    fontWeight: '600',
  },
  connector: {
    flex: 1,
    height: 1.5,
    backgroundColor: '#E5E7EB',
    marginTop: 10.5,
    marginHorizontal: -10,
  },
  connectorActive: {
    backgroundColor: CHECKOUT_PURPLE,
  },
  trustBanner: {
    backgroundColor: '#F5F1FE',
    paddingVertical: 11,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  trustBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#8B5CF6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trustText: {
    fontSize: 11.5,
    lineHeight: 15.5,
    color: '#374151',
    fontWeight: '500',
  },
});
