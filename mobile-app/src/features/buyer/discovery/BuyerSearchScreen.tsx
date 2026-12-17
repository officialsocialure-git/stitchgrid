import React, { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageSourcePropType,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  API_BASE_URL,
  clearRecentBuyerSearches,
  fetchBuyerSearchSuggestions,
  loadRecentBuyerSearches,
  persistRecentBuyerSearch,
  submitProductImageSearch,
} from '@/services';
import type {
  ImageSearchProductItem,
  SearchSuggestionsResponse,
  StructuredSearchCategory,
  StructuredSearchProduct,
  StructuredSearchSupplier,
} from '@/types';

type SearchMode = 'SEARCH' | 'IMAGE' | 'CAMERA';

const PURPLE = '#D68B0E';
const MUTED = '#5C5852';

type PopularSearchItem = {
  label: string;
  params: Record<string, string>;
};

const POPULAR_SEARCHES: PopularSearchItem[] = [
  {
    label: 'Custom Manufacturing',
    params: { customization: 'true', campaign: 'Custom Manufacturing' },
  },
  {
    label: 'Bulk Order',
    params: { hasPriceTiers: 'true', sort: 'POPULAR', campaign: 'Bulk Order' },
  },
  {
    label: 'Sustainable Fabrics',
    params: { categorySlug: 'sustainable-materials', category: 'Sustainable Materials' },
  },
  {
    label: 'Garments',
    params: { categorySlug: 'garments', businessCategory: 'Garments', category: 'Garments' },
  },
  {
    label: 'Sampling',
    params: { categorySlug: 'sampling', businessCategory: 'Sampling', category: 'Sampling' },
  },
  {
    label: 'Trims & Accessories',
    params: { categorySlug: 'trims', businessCategory: 'Trims', category: 'Trims' },
  },
];

type CategoryTileItem = {
  name: string;
  image: ImageSourcePropType;
  fullBleed?: boolean;
  params: Record<string, string>;
};

const TRENDING_CATEGORIES: CategoryTileItem[] = [
  {
    name: 'Garments',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486974/stitchgrid/static/mobile/mobile/image/search/trending-garments.jpg" },
    fullBleed: true,
    params: { categorySlug: 'garments', businessCategory: 'Garments', category: 'Garments' },
  },
  {
    name: 'Fabrics',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486973/stitchgrid/static/mobile/mobile/image/search/trending-fabrics.jpg" },
    fullBleed: true,
    params: { categorySlug: 'fabrics', businessCategory: 'Fabrics', category: 'Fabrics' },
  },
  {
    name: 'Trims',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486979/stitchgrid/static/mobile/mobile/image/search/trending-trims.jpg" },
    fullBleed: true,
    params: { categorySlug: 'trims', businessCategory: 'Trims', category: 'Trims' },
  },
  {
    name: 'Sampling',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486977/stitchgrid/static/mobile/mobile/image/search/trending-sampling.jpg" },
    fullBleed: true,
    params: { categorySlug: 'sampling', businessCategory: 'Sampling', category: 'Sampling' },
  },
  {
    name: 'Denim',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486972/stitchgrid/static/mobile/mobile/image/search/trending-denim.jpg" },
    fullBleed: true,
    params: { categorySlug: 'denim', category: 'Denim' },
  },
  {
    name: 'Cotton',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486972/stitchgrid/static/mobile/mobile/image/search/trending-cotton.jpg" },
    fullBleed: true,
    params: { businessCategory: 'Fabrics', category: 'Cotton' },
  },
  {
    name: 'Knitted',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486976/stitchgrid/static/mobile/mobile/image/search/trending-knitted.jpg" },
    fullBleed: true,
    params: { categorySlug: 'knitted-fabrics', businessCategory: 'Fabrics', category: 'Knitted' },
  },
  {
    name: 'Silk',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486978/stitchgrid/static/mobile/mobile/image/search/trending-silk.jpg" },
    fullBleed: true,
    params: { businessCategory: 'Fabrics', category: 'Silk' },
  },
];

const SUGGESTED_CARDS: CategoryTileItem[] = [
  {
    name: 'Hoodies',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486969/stitchgrid/static/mobile/mobile/image/search/suggested-hoodies.jpg" },
    params: { categorySlug: 'hoodies-and-sweatshirts', category: 'Hoodies & Sweatshirts' },
  },
  {
    name: 'T-Shirts',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486971/stitchgrid/static/mobile/mobile/image/search/suggested-tshirts.jpg" },
    params: { categorySlug: 't-shirts', category: 'T-Shirts' },
  },
  {
    name: 'Fabrics',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486973/stitchgrid/static/mobile/mobile/image/search/trending-fabrics.jpg" },
    params: { categorySlug: 'fabrics', businessCategory: 'Fabrics', category: 'Fabrics' },
  },
  {
    name: 'Trims',
    image: { uri: "https://res.cloudinary.com/yvf288wf/image/upload/v1797486970/stitchgrid/static/mobile/mobile/image/search/suggested-trims.jpg" },
    params: { categorySlug: 'trims', businessCategory: 'Trims', category: 'Trims' },
  },
];

function resolveProductPhotoUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const host = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${host}${url.startsWith('/') ? '' : '/'}${url}`;
}

export default function BuyerSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string; guest?: string }>();
  const isGuest = params.guest === '1';
  const initialMode: SearchMode =
    params.tab === 'IMAGE' ? 'IMAGE' : params.tab === 'CAMERA' ? 'CAMERA' : 'SEARCH';

  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const suggestionReqId = useRef(0);

  const [mode, setMode] = useState<SearchMode>(initialMode);
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [recentLoaded, setRecentLoaded] = useState(false);

  const [suggestions, setSuggestions] = useState<SearchSuggestionsResponse | null>(null);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);

  // Voice dialog / Web speech state
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'IDLE' | 'LISTENING' | 'UNSUPPORTED' | 'ERROR'>('IDLE');
  const [voiceMessage, setVoiceMessage] = useState('');

  // Image / Camera search state
  const [permissionDenied, setPermissionDenied] = useState<'GALLERY' | 'CAMERA' | null>(null);
  const [capturedAsset, setCapturedAsset] = useState<{
    uri: string;
    base64?: string | null;
    mimeType?: string;
    fileName?: string;
    source: 'GALLERY' | 'CAMERA';
  } | null>(null);
  const [imageSearching, setImageSearching] = useState(false);
  const [imageSearchError, setImageSearchError] = useState('');
  const [imageResults, setImageResults] = useState<ImageSearchProductItem[]>([]);
  const [detectedCategory, setDetectedCategory] = useState('');

  const placeholder = useMemo(
    () =>
      mode === 'SEARCH'
        ? 'Search for products, suppliers, categories...'
        : mode === 'IMAGE'
          ? 'Select a product photo to match...'
          : 'Take a photo of a garment or fabric...',
    [mode],
  );

  useEffect(() => {
    let active = true;
    loadRecentBuyerSearches().then((items) => {
      if (active) {
        setRecent(items);
        setRecentLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (mode !== 'SEARCH' || trimmed.length < 1) {
      setSuggestions(null);
      setSuggestionsLoading(false);
      return;
    }

    const reqId = ++suggestionReqId.current;
    setSuggestionsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetchBuyerSearchSuggestions(trimmed, 8);
        if (reqId === suggestionReqId.current) {
          setSuggestions(res);
        }
      } catch {
        if (reqId === suggestionReqId.current) {
          setSuggestions(null);
        }
      } finally {
        if (reqId === suggestionReqId.current) {
          setSuggestionsLoading(false);
        }
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query, mode]);

  const navigateBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace((isGuest ? '/buyer/products?guest=1' : '/workspace?role=BUYER') as any);
    }
  }, [router, isGuest]);

  const saveHistoryAndNavigate = useCallback(
    async (historyLabel: string, routeParams: Record<string, string>) => {
      Keyboard.dismiss();
      if (historyLabel.trim()) {
        const updated = await persistRecentBuyerSearch(historyLabel.trim());
        setRecent(updated);
      }
      router.push({
        pathname: '/buyer/products',
        params: {
          ...routeParams,
          ...(isGuest ? { guest: '1' } : {}),
        },
      } as any);
    },
    [router, isGuest],
  );

  const submitTextSearch = useCallback(
    (override?: string) => {
      const term = (override ?? query).trim();
      if (!term) return;
      void saveHistoryAndNavigate(term, { q: term });
    },
    [query, saveHistoryAndNavigate],
  );

  const handleClearAllRecent = useCallback(async () => {
    const cleared = await clearRecentBuyerSearches();
    setRecent(cleared);
  }, []);

  const runImageSearchBackend = useCallback(
    async (asset: {
      uri: string;
      base64?: string | null;
      mimeType?: string;
      fileName?: string;
      source: 'GALLERY' | 'CAMERA';
    }) => {
      if (!asset.base64) {
        setImageSearchError('Unable to read image data. Please pick or capture another photo.');
        return;
      }
      setImageSearching(true);
      setImageSearchError('');
      try {
        const res = await submitProductImageSearch({
          imageBase64: asset.base64,
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName,
          source: asset.source,
          hint: query.trim() || undefined,
        });
        setImageResults(Array.isArray(res?.items) ? res.items : []);
        setDetectedCategory(res?.detectedAttributes?.preferredCategory || '');
      } catch (e) {
        setImageResults([]);
        setImageSearchError(
          e instanceof Error ? e.message : 'Visual product search failed. Please try again.',
        );
      } finally {
        setImageSearching(false);
      }
    },
    [query],
  );

  const pickOrCaptureImage = useCallback(
    async (camera: boolean) => {
      setPermissionDenied(null);
      setImageSearchError('');
      try {
        const permission = camera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

        if (!permission.granted) {
          setPermissionDenied(camera ? 'CAMERA' : 'GALLERY');
          return;
        }

        const result = camera
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.72,
              base64: true,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              quality: 0.72,
              base64: true,
            });

        if (result.canceled || !result.assets?.[0]) {
          return;
        }

        const asset = result.assets[0];
        const nextAsset = {
          uri: asset.uri,
          base64: asset.base64,
          mimeType: asset.mimeType || 'image/jpeg',
          fileName: asset.fileName || (camera ? 'camera-capture.jpg' : 'gallery-image.jpg'),
          source: (camera ? 'CAMERA' : 'GALLERY') as 'CAMERA' | 'GALLERY',
        };
        setCapturedAsset(nextAsset);
        setImageResults([]);

        // For gallery selection, analyze immediately; for camera, show preview + Retake or Search immediately
        if (!camera) {
          await runImageSearchBackend(nextAsset);
        } else {
          await runImageSearchBackend(nextAsset);
        }
      } catch (e) {
        setImageSearchError(
          e instanceof Error
            ? e.message
            : camera
              ? 'Camera could not be opened on this device.'
              : 'Unable to open photo library.',
        );
      }
    },
    [runImageSearchBackend],
  );

  const selectMode = useCallback(
    (next: SearchMode) => {
      setMode(next);
      setPermissionDenied(null);
      if (next === 'IMAGE') void pickOrCaptureImage(false);
      if (next === 'CAMERA') void pickOrCaptureImage(true);
    },
    [pickOrCaptureImage],
  );

  useEffect(() => {
    if (initialMode === 'IMAGE') void pickOrCaptureImage(false);
    else if (initialMode === 'CAMERA') void pickOrCaptureImage(true);
  }, []);

  const handleMicrophonePress = useCallback(() => {
    Keyboard.dismiss();
    setMode('SEARCH');

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const SpeechRec =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const recognition = new SpeechRec();
          recognition.lang = 'en-US';
          recognition.interimResults = false;
          recognition.maxAlternatives = 1;
          setVoiceStatus('LISTENING');
          setVoiceMessage('Listening... Say a product, fabric, or supplier name.');
          setVoiceModalOpen(true);

          recognition.onresult = (event: any) => {
            const spoken = event?.results?.[0]?.[0]?.transcript || '';
            setVoiceModalOpen(false);
            if (spoken.trim()) {
              setQuery(spoken.trim());
              void submitTextSearch(spoken.trim());
            }
          };
          recognition.onerror = () => {
            setVoiceStatus('ERROR');
            setVoiceMessage('Microphone permission denied or no speech detected. Type your query instead.');
          };
          recognition.onend = () => {
            setVoiceStatus((prev) => (prev === 'LISTENING' ? 'IDLE' : prev));
          };
          recognition.start();
          return;
        } catch {}
      }
    }

    setVoiceStatus('UNSUPPORTED');
    setVoiceMessage(
      'Voice recognition is not supported in this mobile runtime build. Please type your search query or use Image / Camera Search.',
    );
    setVoiceModalOpen(true);
  }, [submitTextSearch]);

  const handleSuggestionProduct = (prod: StructuredSearchProduct) => {
    void persistRecentBuyerSearch(prod.name).then(setRecent);
    router.push({
      pathname: '/buyer/product/[productId]',
      params: { productId: prod.id, ...(isGuest ? { guest: '1' } : {}) },
    } as any);
  };

  const handleSuggestionSupplier = (sup: StructuredSearchSupplier) => {
    if (sup.supplierProfileId) {
      void saveHistoryAndNavigate(sup.name, { supplierProfileId: sup.supplierProfileId });
    } else {
      void saveHistoryAndNavigate(sup.name, { q: sup.name });
    }
  };

  const handleSuggestionCategory = (cat: StructuredSearchCategory) => {
    const routeParams: Record<string, string> = {
      categorySlug: cat.slug,
      category: cat.name,
    };
    if (cat.filterType === 'BUSINESS_CATEGORY' && cat.filterValue) {
      routeParams.businessCategory = cat.filterValue;
    }
    void saveHistoryAndNavigate(cat.name, routeParams);
  };

  const renderChip = (
    label: string,
    icon: string,
    onPress: () => void,
    accent = false,
  ) => (
    <Pressable
      key={label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.chip, pressed && styles.pressedItem]}
    >
      <MaterialCommunityIcons
        name={icon as any}
        size={15.5}
        color={accent ? PURPLE : '#5C5852'}
      />
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );

  const showSuggestionsDropdown =
    mode === 'SEARCH' &&
    query.trim().length > 0 &&
    (suggestionsLoading ||
      (suggestions &&
        ((suggestions.suggestions?.length || 0) > 0 ||
          (suggestions.structured?.products?.length || 0) > 0 ||
          (suggestions.structured?.suppliers?.length || 0) > 0 ||
          (suggestions.structured?.categories?.length || 0) > 0)));

  return (
    <View style={styles.screen}>
      {/* Top Search Header */}
      <View style={styles.topBar}>
        <Pressable
          onPress={navigateBack}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={styles.backButton}
        >
          <MaterialCommunityIcons name="arrow-left" size={24} color="#17181C" />
        </Pressable>

        <View style={styles.searchInputWrap}>
          <MaterialCommunityIcons name="magnify" size={20} color="#5C5852" />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            placeholder={placeholder}
            placeholderTextColor="#6E685F"
            style={styles.searchInput}
            returnKeyType="search"
            autoFocus={initialMode === 'SEARCH'}
            onSubmitEditing={() => submitTextSearch()}
            accessibilityLabel="Search input"
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => {
                setQuery('');
                setSuggestions(null);
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear search query"
            >
              <MaterialCommunityIcons name="close-circle" size={18} color="#6E685F" />
            </Pressable>
          ) : null}
          <Pressable
            onPress={handleMicrophonePress}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Voice search"
          >
            <MaterialCommunityIcons name="microphone-outline" size={21} color="#5C5852" />
          </Pressable>
          <Pressable
            onPress={() => selectMode('CAMERA')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Camera search"
          >
            <MaterialCommunityIcons name="camera-outline" size={22} color="#5C5852" />
          </Pressable>
        </View>
      </View>

      {/* Search Mode Tabs */}
      <View style={styles.tabs}>
        {(
          [
            ['SEARCH', 'Search'],
            ['IMAGE', 'Image Search'],
            ['CAMERA', 'Camera Search'],
          ] as [SearchMode, string][]
        ).map(([key, label]) => {
          const isActive = mode === key;
          return (
            <Pressable
              key={key}
              onPress={() => selectMode(key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={label}
              style={styles.tab}
            >
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>{label}</Text>
              {isActive ? <View style={styles.tabIndicator} /> : null}
            </Pressable>
          );
        })}
      </View>

      {/* Main Content */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {mode === 'SEARCH' ? (
          <>
            {/* Live Typing Suggestions */}
            {showSuggestionsDropdown ? (
              <View style={styles.suggestionsBox}>
                {suggestionsLoading && !suggestions ? (
                  <View style={styles.suggestionsLoadingRow}>
                    <ActivityIndicator size="small" color={PURPLE} />
                    <Text style={styles.suggestionsMutedText}>Searching products, suppliers & categories...</Text>
                  </View>
                ) : null}

                <Pressable
                  onPress={() => submitTextSearch(query)}
                  style={styles.suggestionRow}
                  accessibilityRole="button"
                >
                  <MaterialCommunityIcons name="magnify" size={18} color={PURPLE} />
                  <Text style={styles.suggestionPrimaryText} numberOfLines={1}>
                    Search &ldquo;{query.trim()}&rdquo;
                  </Text>
                  <MaterialCommunityIcons name="arrow-top-left" size={16} color="#6E685F" />
                </Pressable>

                {suggestions?.structured?.categories?.map((cat) => (
                  <Pressable
                    key={`cat-${cat.id}`}
                    onPress={() => handleSuggestionCategory(cat)}
                    style={styles.suggestionRow}
                  >
                    <MaterialCommunityIcons name="shape-outline" size={18} color={PURPLE} />
                    <View style={styles.suggestionInfoCol}>
                      <Text style={styles.suggestionText} numberOfLines={1}>
                        {cat.name}
                      </Text>
                      <Text style={styles.suggestionSubText}>Category</Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6E685F" />
                  </Pressable>
                ))}

                {suggestions?.structured?.suppliers?.map((sup) => (
                  <Pressable
                    key={`sup-${sup.id}`}
                    onPress={() => handleSuggestionSupplier(sup)}
                    style={styles.suggestionRow}
                  >
                    <MaterialCommunityIcons name="factory" size={18} color="#D68B0E" />
                    <View style={styles.suggestionInfoCol}>
                      <Text style={styles.suggestionText} numberOfLines={1}>
                        {sup.name}
                      </Text>
                      <Text style={styles.suggestionSubText} numberOfLines={1}>
                        Supplier{sup.city ? ` • ${sup.city}` : ''}
                      </Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6E685F" />
                  </Pressable>
                ))}

                {suggestions?.structured?.products?.map((prod) => (
                  <Pressable
                    key={`prod-${prod.id}`}
                    onPress={() => handleSuggestionProduct(prod)}
                    style={styles.suggestionRow}
                  >
                    <MaterialCommunityIcons name="package-variant-closed" size={18} color="#3F3D39" />
                    <View style={styles.suggestionInfoCol}>
                      <Text style={styles.suggestionText} numberOfLines={1}>
                        {prod.name}
                      </Text>
                      <Text style={styles.suggestionSubText} numberOfLines={1}>
                        {prod.businessCategory || prod.itemType}
                        {prod.moq ? ` • MOQ ${prod.moq}` : ''}
                      </Text>
                    </View>
                    <MaterialCommunityIcons name="chevron-right" size={18} color="#6E685F" />
                  </Pressable>
                ))}

                {(suggestions?.suggestions || [])
                  .filter(
                    (term) =>
                      !suggestions?.structured?.products?.some(
                        (p) => p.name.toLowerCase() === term.toLowerCase(),
                      ) &&
                      !suggestions?.structured?.categories?.some(
                        (c) => c.name.toLowerCase() === term.toLowerCase(),
                      ),
                  )
                  .slice(0, 4)
                  .map((term, idx) => (
                    <Pressable
                      key={`term-${term}-${idx}`}
                      onPress={() => submitTextSearch(term)}
                      style={styles.suggestionRow}
                    >
                      <MaterialCommunityIcons name="magnify" size={17} color="#5C5852" />
                      <Text style={styles.suggestionText} numberOfLines={1}>
                        {term}
                      </Text>
                      <MaterialCommunityIcons name="arrow-top-left" size={16} color="#6E685F" />
                    </Pressable>
                  ))}
              </View>
            ) : null}

            {/* Recent Searches */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Recent Searches</Text>
              <Pressable
                onPress={() => void handleClearAllRecent()}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Clear all recent searches"
              >
                <Text style={styles.viewAll}>Clear All</Text>
              </Pressable>
            </View>
            {!recentLoaded ? (
              <ActivityIndicator size="small" color={PURPLE} style={{ alignSelf: 'flex-start', marginBottom: 8 }} />
            ) : recent.length > 0 ? (
              <View style={styles.chipsWrap}>
                {recent.map((item) =>
                  renderChip(item, 'history', () => submitTextSearch(item)),
                )}
              </View>
            ) : (
              <Text style={styles.emptyText}>
                No recent searches yet. Searches you run will appear here.
              </Text>
            )}

            {/* Popular Searches */}
            <Text style={[styles.sectionTitle, styles.sectionGap]}>Popular Searches</Text>
            <View style={styles.chipsWrap}>
              {POPULAR_SEARCHES.map((item) =>
                renderChip(
                  item.label,
                  'trending-up',
                  () => void saveHistoryAndNavigate(item.label, item.params),
                  true,
                ),
              )}
            </View>

            {/* Trending Categories */}
            <View style={[styles.sectionHeader, styles.sectionGap]}>
              <Text style={styles.sectionTitle}>Trending Categories</Text>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/buyer/popular-categories',
                    params: isGuest ? { guest: '1' } : undefined,
                  } as any)
                }
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="View all categories"
              >
                <Text style={styles.viewAll}>View All</Text>
              </Pressable>
            </View>
            <View style={styles.categoryGrid}>
              {TRENDING_CATEGORIES.map((item) => (
                <Pressable
                  key={item.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Browse ${item.name}`}
                  style={({ pressed }) => [styles.categoryItem, pressed && styles.pressedItem]}
                  onPress={() => void saveHistoryAndNavigate(item.name, item.params)}
                >
                  <View style={styles.categoryImageWrap}>
                    <Image
                      source={item.image}
                      style={styles.categoryImage}
                      resizeMode={item.fullBleed ? 'cover' : 'contain'}
                    />
                  </View>
                  <Text numberOfLines={1} style={styles.categoryLabel}>
                    {item.name}
                  </Text>
                </Pressable>
              ))}
            </View>

            {/* Suggested for You (Single horizontal 4-card row matching reference) */}
            <Text style={[styles.sectionTitle, styles.sectionGap]}>Suggested for You</Text>
            <View style={styles.suggestedRow}>
              {SUGGESTED_CARDS.map((item) => (
                <Pressable
                  key={item.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Suggested ${item.name}`}
                  style={({ pressed }) => [styles.suggestedCard, pressed && styles.pressedItem]}
                  onPress={() => void saveHistoryAndNavigate(item.name, item.params)}
                >
                  <View style={styles.suggestedImageWrap}>
                    <Image source={item.image} style={styles.suggestedImage} resizeMode="cover" />
                  </View>
                  <Text numberOfLines={1} style={styles.suggestedLabel}>
                    {item.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          /* Image Search & Camera Search Flows */
          <View style={styles.visualSearchPanel}>
            {permissionDenied ? (
              <View style={styles.visualStateCard}>
                <MaterialCommunityIcons
                  name={permissionDenied === 'CAMERA' ? 'camera-off-outline' : 'image-off-outline'}
                  size={38}
                  color={PURPLE}
                />
                <Text style={styles.visualStateTitle}>
                  {permissionDenied === 'CAMERA'
                    ? 'Camera Permission Required'
                    : 'Photo Library Permission Required'}
                </Text>
                <Text style={styles.visualStateSubtitle}>
                  Allow access so STITCHGRID can match your garment or fabric photo against verified
                  supplier products.
                </Text>
                <View style={styles.visualActionRow}>
                  <Pressable
                    onPress={() => void Linking.openSettings()}
                    style={styles.secondaryOutlineBtn}
                  >
                    <Text style={styles.secondaryOutlineText}>Open Settings</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void pickOrCaptureImage(permissionDenied === 'CAMERA')}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryBtnText}>Try Again</Text>
                  </Pressable>
                </View>
              </View>
            ) : !capturedAsset ? (
              <View style={styles.visualStateCard}>
                <View style={styles.visualIconCircle}>
                  <MaterialCommunityIcons
                    name={mode === 'CAMERA' ? 'camera-outline' : 'image-search-outline'}
                    size={32}
                    color={PURPLE}
                  />
                </View>
                <Text style={styles.visualStateTitle}>
                  {mode === 'CAMERA' ? 'Search With Camera' : 'Search by Product Photo'}
                </Text>
                <Text style={styles.visualStateSubtitle}>
                  {mode === 'CAMERA'
                    ? 'Snap a photo of any garment, fabric swatch, button, or zipper to find matching suppliers.'
                    : 'Choose an image from your gallery to search matching products across verified STITCHGRID manufacturers.'}
                </Text>
                <Pressable
                  onPress={() => void pickOrCaptureImage(mode === 'CAMERA')}
                  style={styles.primaryBtn}
                >
                  <MaterialCommunityIcons
                    name={mode === 'CAMERA' ? 'camera' : 'image-plus'}
                    size={18}
                    color="#FFFFFF"
                  />
                  <Text style={styles.primaryBtnText}>
                    {mode === 'CAMERA' ? 'Open Camera' : 'Select Image'}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.previewCard}>
                  <Image
                    source={{ uri: capturedAsset.uri }}
                    style={styles.previewThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.previewMeta}>
                    <Text style={styles.previewTitle}>
                      {capturedAsset.source === 'CAMERA' ? 'Captured Photo' : 'Selected Image'}
                    </Text>
                    {detectedCategory ? (
                      <Text style={styles.previewBadgeText}>
                        Matched Category: {detectedCategory}
                      </Text>
                    ) : null}
                    <View style={styles.previewBtnsRow}>
                      <Pressable
                        onPress={() => void pickOrCaptureImage(capturedAsset.source === 'CAMERA')}
                        style={styles.secondaryOutlineBtn}
                      >
                        <Text style={styles.secondaryOutlineText}>
                          {capturedAsset.source === 'CAMERA' ? 'Retake' : 'Change Photo'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void runImageSearchBackend(capturedAsset)}
                        style={styles.primaryBtnSmall}
                      >
                        <Text style={styles.primaryBtnText}>Search Again</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>

                {imageSearching ? (
                  <View style={styles.visualStateCard}>
                    <ActivityIndicator size="large" color={PURPLE} />
                    <Text style={styles.visualStateSubtitle}>
                      Matching your image against approved marketplace products...
                    </Text>
                  </View>
                ) : imageSearchError ? (
                  <View style={styles.visualStateCard}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={32} color="#B91C1C" />
                    <Text style={styles.visualStateTitle}>Image Search Failed</Text>
                    <Text style={styles.visualStateSubtitle}>{imageSearchError}</Text>
                    <Pressable
                      onPress={() => void runImageSearchBackend(capturedAsset)}
                      style={styles.primaryBtn}
                    >
                      <Text style={styles.primaryBtnText}>Retry Match</Text>
                    </Pressable>
                  </View>
                ) : imageResults.length > 0 ? (
                  <View style={styles.resultsSection}>
                    <View style={styles.sectionHeader}>
                      <Text style={styles.sectionTitle}>
                        Visual Matches ({imageResults.length})
                      </Text>
                      {detectedCategory ? (
                        <Pressable
                          onPress={() =>
                            void saveHistoryAndNavigate(detectedCategory, {
                              businessCategory: detectedCategory,
                              category: detectedCategory,
                            })
                          }
                        >
                          <Text style={styles.viewAll}>Browse {detectedCategory}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <View style={styles.matchesGrid}>
                      {imageResults.map((item) => {
                        const rawPhoto = item.imageUrl || item.images?.[0]?.imageUrl;
                        const photoUrl = resolveProductPhotoUrl(rawPhoto);
                        return (
                          <Pressable
                            key={item.id}
                            onPress={() =>
                              router.push({
                                pathname: '/buyer/product/[productId]',
                                params: { productId: item.id, ...(isGuest ? { guest: '1' } : {}) },
                              } as any)
                            }
                            style={styles.matchCard}
                          >
                            <View style={styles.matchPhotoWrap}>
                              {photoUrl ? (
                                <Image
                                  source={{ uri: photoUrl }}
                                  style={styles.coverImage}
                                  resizeMode="cover"
                                />
                              ) : (
                                <MaterialCommunityIcons name="image-outline" size={28} color="#8F877D" />
                              )}
                            </View>
                            <View style={styles.matchBody}>
                              <Text numberOfLines={1} style={styles.matchTitle}>
                                {item.name}
                              </Text>
                              <Text numberOfLines={1} style={styles.matchMeta}>
                                {item.businessCategory || item.itemType}
                              </Text>
                              <Text numberOfLines={1} style={styles.matchPrice}>
                                {item.unitPrice != null ? `₹${Number(item.unitPrice)}` : 'Price on request'}
                                {item.moq ? `  •  MOQ ${item.moq}` : ''}
                              </Text>
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </View>
        )}
      </ScrollView>

      {/* Voice Search Feedback Modal */}
      <Modal
        visible={voiceModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setVoiceModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.visualIconCircle}>
              <MaterialCommunityIcons
                name={voiceStatus === 'LISTENING' ? 'microphone' : 'microphone-off'}
                size={30}
                color={PURPLE}
              />
            </View>
            <Text style={styles.visualStateTitle}>
              {voiceStatus === 'LISTENING' ? 'Listening...' : 'Voice Search Notice'}
            </Text>
            <Text style={styles.visualStateSubtitle}>{voiceMessage}</Text>
            <View style={styles.visualActionRow}>
              <Pressable
                onPress={() => {
                  setVoiceModalOpen(false);
                  inputRef.current?.focus();
                }}
                style={styles.primaryBtn}
              >
                <Text style={styles.primaryBtnText}>Type Search Query</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  topBar: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
  },
  backButton: {
    width: 30,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInputWrap: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.2,
    borderColor: '#E9DCCB',
    paddingHorizontal: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 13.5,
  },
  tabs: {
    height: 46,
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#E9DCCB',
    backgroundColor: '#FFFFFF',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  tabText: {
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 13.5,
    fontWeight: '500',
  },
  tabTextActive: {
    color: PURPLE,
    fontWeight: '700',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: 0,
    height: 2.5,
    width: '68%',
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    backgroundColor: PURPLE,
  },
  scroll: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 28,
  },
  suggestionsBox: {
    marginBottom: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    shadowColor: '#17181C',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  suggestionsLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  suggestionsMutedText: {
    color: MUTED,
    fontFamily: 'Inter',
    fontSize: 12.5,
  },
  suggestionRow: {
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#FDFCF8',
  },
  suggestionInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  suggestionPrimaryText: {
    flex: 1,
    color: PURPLE,
    fontFamily: 'Inter',
    fontSize: 13.5,
    fontWeight: '700',
  },
  suggestionText: {
    flex: 1,
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 13.5,
    fontWeight: '500',
  },
  suggestionSubText: {
    color: '#5C5852',
    fontFamily: 'Inter',
    fontSize: 11,
    marginTop: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 16.5,
    fontWeight: '700',
  },
  viewAll: {
    color: PURPLE,
    fontFamily: 'Inter',
    fontSize: 13,
    fontWeight: '600',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8.5,
  },
  chip: {
    minHeight: 36,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
  },
  chipText: {
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 12.5,
    fontWeight: '500',
  },
  pressedItem: {
    opacity: 0.78,
  },
  emptyText: {
    color: MUTED,
    fontFamily: 'Inter',
    fontSize: 12.5,
    paddingVertical: 6,
  },
  sectionGap: {
    marginTop: 22,
    marginBottom: 12,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 14,
  },
  categoryItem: {
    width: '23%',
    alignItems: 'center',
  },
  categoryImageWrap: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 14,
    backgroundColor: '#FDFCF8',
    borderWidth: 1,
    borderColor: '#E9DCCB',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryImage: {
    width: '100%',
    height: '100%',
  },
  categoryLabel: {
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 6,
    textAlign: 'center',
  },
  suggestedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  suggestedCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    paddingBottom: 7,
    shadowColor: '#17181C',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  suggestedImageWrap: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#FDFCF8',
    overflow: 'hidden',
  },
  suggestedImage: {
    width: '100%',
    height: '100%',
  },
  suggestedLabel: {
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 11.5,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 2,
  },
  visualSearchPanel: {
    gap: 14,
  },
  visualStateCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F8E0C8',
    backgroundColor: '#FDFCF8',
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },
  visualIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FDFCF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  visualStateTitle: {
    fontFamily: 'Inter',
    fontSize: 16,
    fontWeight: '700',
    color: '#17181C',
    textAlign: 'center',
  },
  visualStateSubtitle: {
    fontFamily: 'Inter',
    fontSize: 13,
    lineHeight: 19,
    color: '#5C5852',
    textAlign: 'center',
  },
  visualActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: PURPLE,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
  },
  primaryBtnSmall: {
    backgroundColor: PURPLE,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontFamily: 'Inter',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryOutlineBtn: {
    borderWidth: 1,
    borderColor: '#E9DCCB',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryOutlineText: {
    color: '#17181C',
    fontFamily: 'Inter',
    fontSize: 12.5,
    fontWeight: '600',
  },
  previewCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#F8E0C8',
    backgroundColor: '#FDFCF8',
    alignItems: 'center',
  },
  previewThumb: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: '#F8E0C8',
  },
  previewMeta: {
    flex: 1,
    gap: 5,
  },
  previewTitle: {
    fontFamily: 'Inter',
    fontSize: 14,
    fontWeight: '700',
    color: '#17181C',
  },
  previewBadgeText: {
    fontFamily: 'Inter',
    fontSize: 12,
    fontWeight: '600',
    color: PURPLE,
  },
  previewBtnsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  resultsSection: {
    marginTop: 4,
  },
  matchesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  matchCard: {
    width: '48.5%',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E9DCCB',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  matchPhotoWrap: {
    width: '100%',
    height: 126,
    backgroundColor: '#FDFCF8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImage: {
    width: '100%',
    height: '100%',
  },
  matchBody: {
    padding: 10,
    gap: 3,
  },
  matchTitle: {
    fontFamily: 'Inter',
    fontSize: 13,
    fontWeight: '700',
    color: '#17181C',
  },
  matchMeta: {
    fontFamily: 'Inter',
    fontSize: 11.5,
    color: '#5C5852',
  },
  matchPrice: {
    fontFamily: 'Inter',
    fontSize: 12,
    fontWeight: '700',
    color: PURPLE,
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(23, 24, 28, 0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
});
