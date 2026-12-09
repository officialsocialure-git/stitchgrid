import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getAddressById,
  saveBuyerAddress,
  validateAddressForm,
  type AddressFieldErrors,
  type AddressFormValues,
} from '@/services/marketplace/addressService';
import {
  CHECKOUT_PURPLE,
  CheckoutStepperHeader,
  TrustSecurityBanner,
} from '@/features/buyer/sourcing/components/CheckoutStepperHeader';

export default function BuyerAddAddressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ editId?: string; returnTo?: string; guest?: string }>();
  const editId = typeof params.editId === 'string' ? params.editId : '';
  const returnTo = typeof params.returnTo === 'string' ? params.returnTo : '';
  const isGuest = params.guest === '1';

  const [form, setForm] = useState<AddressFormValues>({
    fullName: '',
    phone: '',
    addressLine: '',
    pincode: '',
    locality: '',
    city: '',
    district: '',
    state: '',
    isDefault: true,
  });
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [submitError, setSubmitError] = useState('');
  const [loading, setLoading] = useState(Boolean(editId));
  const [saving, setSaving] = useState(false);
  const [pinLookupBusy, setPinLookupBusy] = useState(false);
  const [pinLookupMessage, setPinLookupMessage] = useState('');
  const pinLookupRequest = useRef(0);

  useEffect(() => {
    if (!editId) return;
    let active = true;
    setLoading(true);
    getAddressById(editId)
      .then(found => {
        if (!active) return;
        if (found) {
          setForm({
            fullName: found.fullName,
            phone: found.phone,
            addressLine: found.addressLine,
            pincode: found.pincode,
            locality: found.locality,
            city: found.city,
            district: found.district,
            state: found.state,
            isDefault: found.isDefault,
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [editId]);

  const setField = <K extends keyof AddressFormValues>(key: K, value: AddressFormValues[K]) => {
    setForm(prev => ({ ...prev, [key]: value }));
    if (errors[key]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    if (submitError) setSubmitError('');
  };

  const handlePincodeChange = async (value: string) => {
    const pincode = value.replace(/\D/g, '').slice(0, 6);
    setField('pincode', pincode);
    setPinLookupMessage('');
    const requestId = ++pinLookupRequest.current;

    if (pincode.length !== 6) {
      setPinLookupBusy(false);
      setForm(prev => ({ ...prev, locality: '', city: '', district: '', state: '' }));
      return;
    }

    setPinLookupBusy(true);
    try {
      const response = await fetch(`https://api.postalpincode.in/pincode/${pincode}`);
      if (!response.ok) throw new Error('PIN lookup failed');
      const payload = await response.json();
      if (requestId !== pinLookupRequest.current) return;
      const result = Array.isArray(payload) ? payload[0] : null;
      const offices = Array.isArray(result?.PostOffice) ? result.PostOffice : [];
      if (result?.Status !== 'Success' || offices.length === 0) {
        setPinLookupMessage('PIN code not found. Please enter location details manually.');
        return;
      }
      const office = offices[0];
      setForm(prev => ({
        ...prev,
        pincode,
        locality: office.Name || prev.locality,
        city: office.Block && office.Block !== 'NA' ? office.Block : (office.District || prev.city),
        district: office.District || prev.district,
        state: office.State || prev.state,
      }));
      setPinLookupMessage(offices.length > 1
        ? `Location filled from ${office.Name}. Please verify locality and city.`
        : 'Locality, city, district and state filled. Please verify before saving.');
    } catch {
      if (requestId === pinLookupRequest.current) {
        setPinLookupMessage('Could not fetch PIN details. Please enter location manually.');
      }
    } finally {
      if (requestId === pinLookupRequest.current) setPinLookupBusy(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    if (pinLookupBusy) {
      setSubmitError('Please wait for PIN code lookup to finish.');
      return;
    }
    const validation = validateAddressForm(form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSubmitError('Please review the highlighted fields before saving.');
      return;
    }

    setSaving(true);
    setSubmitError('');
    try {
      await saveBuyerAddress(form, editId || undefined);
      if (returnTo === 'payment') {
        router.replace((isGuest ? '/buyer/payment-method?guest=1' : '/buyer/payment-method') as any);
      } else {
        router.replace((isGuest ? '/buyer/delivery-address?guest=1' : '/buyer/delivery-address') as any);
      }
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const renderFloatingField = (
    key: keyof AddressFormValues,
    label: string,
    required: boolean,
    options?: {
      placeholder?: string;
      keyboardType?: 'default' | 'phone-pad' | 'number-pad';
      multiline?: boolean;
      maxLength?: number;
      flex?: number;
    },
  ) => {
    const value = String(form[key] ?? '');
    const fieldError = errors[key];
    return (
      <View style={[styles.fieldWrapper, options?.flex ? { flex: options.flex } : null]}>
        <View style={styles.floatingLabelRow}>
          <Text style={styles.floatingLabel}>
            {label}
            {required ? <Text style={styles.requiredStar}> *</Text> : null}
          </Text>
        </View>
        <View
          style={[
            styles.inputBox,
            options?.multiline && styles.inputBoxMultiline,
            Boolean(fieldError) && styles.inputBoxError,
          ]}
        >
          <TextInput
            value={value}
            onChangeText={text => key === 'pincode' ? void handlePincodeChange(text) : setField(key, text as any)}
            placeholder={options?.placeholder || label}
            placeholderTextColor="#9CA3AF"
            keyboardType={options?.keyboardType || 'default'}
            multiline={options?.multiline}
            maxLength={options?.maxLength}
            textAlignVertical={options?.multiline ? 'top' : 'center'}
            style={[styles.textInput, options?.multiline && styles.textInputMultiline]}
          />
        </View>
        {fieldError ? <Text style={styles.fieldErrorText}>{fieldError}</Text> : null}
        {key === 'pincode' && pinLookupBusy ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 }}><ActivityIndicator size="small" color={CHECKOUT_PURPLE} /><Text style={styles.loadingText}>Finding locality, city, district and state...</Text></View> : null}
        {key === 'pincode' && pinLookupMessage ? <Text style={{ color: '#6B7280', fontSize: 11, marginTop: 6 }}>{pinLookupMessage}</Text> : null}
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <CheckoutStepperHeader
        title={editId ? 'Edit Address' : 'Add Address'}
        currentStep={2}
        variant="flow"
        guestMode={isGuest}
      />

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={CHECKOUT_PURPLE} />
          <Text style={styles.loadingText}>Loading address details...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.formContent,
            { paddingBottom: Math.max(insets.bottom, 18) + 12 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {submitError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerText}>{submitError}</Text>
            </View>
          ) : null}

          {renderFloatingField('fullName', 'Name', true, {
            placeholder: 'Enter recipient / buyer name',
          })}

          {renderFloatingField('phone', 'Phone', true, {
            placeholder: '+91 9876543210',
            keyboardType: 'phone-pad',
            maxLength: 16,
          })}

          {renderFloatingField('addressLine', 'Address', true, {
            placeholder: 'Building, Street, Industrial Area',
            multiline: true,
          })}

          <View style={styles.twoColRow}>
            {renderFloatingField('pincode', 'Pincode', true, {
              placeholder: '6-digit pincode',
              keyboardType: 'number-pad',
              maxLength: 6,
              flex: 1,
            })}
            {renderFloatingField('locality', 'Locality', false, {
              placeholder: 'Area / Sector',
              flex: 1,
            })}
          </View>

          {renderFloatingField('city', 'City', true, {
            placeholder: 'Enter city',
          })}

          <View style={styles.twoColRow}>
            {renderFloatingField('district', 'District', true, {
              placeholder: 'Enter district',
              flex: 1,
            })}
            {renderFloatingField('state', 'State', true, {
              placeholder: 'Enter state',
              flex: 1,
            })}
          </View>

          <View style={styles.defaultSwitchRow}>
            <Switch
              value={form.isDefault}
              onValueChange={val => setField('isDefault', val)}
              trackColor={{ false: '#D1D5DB', true: CHECKOUT_PURPLE }}
              thumbColor="#FFFFFF"
            />
            <Text style={styles.defaultSwitchLabel}>Mark as Default</Text>
          </View>

          <Pressable
            style={[styles.saveButton, saving && { opacity: 0.7 }]}
            onPress={() => void handleSave()}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Save Address"
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.saveButtonText}>Save Address</Text>
            )}
          </Pressable>

          <View style={styles.trustWrap}>
            <TrustSecurityBanner />
          </View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: '#6B7280',
  },
  scroll: {
    flex: 1,
  },
  formContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    gap: 14,
  },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorBannerText: {
    fontSize: 12.5,
    color: '#B91C1C',
    fontWeight: '600',
  },
  fieldWrapper: {
    position: 'relative',
  },
  floatingLabelRow: {
    position: 'absolute',
    top: -8,
    left: 12,
    zIndex: 2,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 4,
  },
  floatingLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#4B5563',
  },
  requiredStar: {
    color: '#DC2626',
  },
  inputBox: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  inputBoxMultiline: {
    minHeight: 72,
    paddingVertical: 10,
    justifyContent: 'flex-start',
  },
  inputBoxError: {
    borderColor: '#DC2626',
  },
  textInput: {
    fontSize: 14,
    color: '#111827',
    padding: 0,
  },
  textInputMultiline: {
    minHeight: 50,
  },
  fieldErrorText: {
    marginTop: 4,
    fontSize: 11,
    color: '#DC2626',
    fontWeight: '500',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  defaultSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  defaultSwitchLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#111827',
  },
  saveButton: {
    height: 48,
    borderRadius: 10,
    backgroundColor: CHECKOUT_PURPLE,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  trustWrap: {
    marginTop: 6,
    marginHorizontal: -16,
  },
});
