import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import { AppBottomNav } from '@/components/navigation/AppBottomNav';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPost, API_BASE_URL } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';
import { subscribeRealtime } from '@/services/realtime';

const P = ui.accent;
type Msg = { id: string; conversationId: string; senderUserId: string; body: string; createdAt: string; sender?: { fullName?: string } };
type Org = { id: string; name: string; city?: string | null; verificationStatus?: string; logoUrl?: string | null };
type Conv = {
  id: string; buyerOrgId: string; supplierOrgId: string;
  buyer?: Org; supplier?: Org; otherOrganization?: Org;
  createdAt: string; messages?: Msg[]; linkedOrder?: { id: string; poNumber: string; status: string; item: string } | null;
  linkedSamplesCount?: number; unreadCount?: number;
};
const mediaUrl = (url?: string | null) => !url ? '' : url.startsWith('http') ? url : `${API_BASE_URL.replace('/api', '')}${url.startsWith('/') ? '' : '/'}${url}`;
const clock = (value?: string) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};
type ConversationCategory = 'INQUIRIES' | 'ORDERS' | 'SAMPLES';
const categoryOf = (conversation: Conv): ConversationCategory =>
  (conversation.linkedSamplesCount || 0) > 0 ? 'SAMPLES' : conversation.linkedOrder ? 'ORDERS' : 'INQUIRIES';
const categoryLabel = (category: ConversationCategory) =>
  category === 'SAMPLES' ? 'Sample' : category === 'ORDERS' ? 'Order' : 'Inquiry';

const ChatItemSeparator = () => <View style={{ height: 14 }} />;

const MemoConversationCard = memo(function ConversationCard({
  item,
  org,
  onPress,
}: {
  item: Conv;
  org: Org;
  onPress: (conversationId: string) => void;
}) {
  const latest = item.messages?.[0];
  const category = categoryOf(item);
  const unread = item.unreadCount || 0;
  const logo = mediaUrl(org.logoUrl);

  return (
    <Pressable style={s.chatCard} onPress={() => onPress(item.id)}>
      <View style={s.avatar}>
        {logo ? (
          <Image source={{ uri: logo }} style={s.avatarImage} resizeMode="cover" />
        ) : (
          <MaterialCommunityIcons
            name={category === 'ORDERS' ? 'factory' : category === 'SAMPLES' ? 'hanger' : 'storefront-outline'}
            size={29}
            color={P}
          />
        )}
      </View>
      <View style={s.chatBody}>
        <View style={s.chatTop}>
          <View style={s.nameWrap}>
            <Text numberOfLines={1} style={s.chatName}>{org.name}</Text>
            {org.verificationStatus === 'APPROVED' && (
              <MaterialCommunityIcons name="check-decagram" size={18} color="#6417CF" />
            )}
          </View>
          <View style={[s.categoryPill, category === 'ORDERS' ? s.orderPill : category === 'SAMPLES' ? s.samplePill : s.inquiryPill]}>
            <Text style={[s.categoryText, category === 'ORDERS' ? s.orderText : category === 'SAMPLES' ? s.sampleText : s.inquiryText]}>
              {categoryLabel(category)}
            </Text>
          </View>
        </View>
        <View style={s.previewRow}>
          <Text numberOfLines={1} style={s.preview}>
            {latest?.body || (item.linkedOrder ? `Purchase Order ${item.linkedOrder.poNumber}` : 'Start your conversation')}
          </Text>
          <Text style={s.chatTime}>{clock(latest?.createdAt || item.createdAt)}</Text>
        </View>
        <View style={s.bottomMeta}>
          {!!org.city && <Text numberOfLines={1} style={s.city}>{org.city}</Text>}
          {!!unread && <View style={s.unreadBadge}><Text style={s.unreadText}>{unread > 99 ? '99+' : unread}</Text></View>}
        </View>
      </View>
    </Pressable>
  );
});

const MemoMessageRow = memo(function MessageRow({ item, mine }: { item: Msg; mine: boolean }) {
  return (
    <View style={[s.msgRow, mine ? s.right : s.left]}>
      <View style={[s.bubble, mine ? s.mine : s.theirs]}>
        {!mine && <Text style={s.sender}>{item.sender?.fullName || 'Supplier'}</Text>}
        <Text style={[s.msgText, mine && { color: '#FFFFFF' }]}>{item.body}</Text>
        <Text style={[s.msgTime, mine && { color: '#E5D5FF' }]}>{clock(item.createdAt)}</Text>
      </View>
    </View>
  );
});

export default function BuyerChatScreen() {
  const router = useRouter();
  const { conversationId } = useLocalSearchParams<{ conversationId?: string }>();
  const [user, setUser] = useState<{ id: string; fullName?: string } | null>(null);
  const [activeRole, setActiveRole] = useState<'BUYER' | 'SUPPLIER'>('BUYER');
  const [convs, setConvs] = useState<Conv[]>([]);
  const [activeId, setActiveId] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [threadError, setThreadError] = useState('');
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const list = useRef<FlatList<Msg>>(null);
  const stickToBottom = useRef(true);
  const active = useRef(activeId);
  active.current = activeId;
  const conversation = useMemo(() => convs.find(item => item.id === activeId) || null, [convs, activeId]);
  const otherOrg = useCallback(
    (item: Conv): Org => item.otherOrganization || (activeRole === 'SUPPLIER' ? item.buyer : item.supplier) || { id: '', name: 'Manufacturing Partner' },
    [activeRole],
  );

  useEffect(() => {
    if (typeof conversationId === 'string' && conversationId) setActiveId(conversationId);
  }, [conversationId]);

  const loadConvs = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [data, userRaw, membershipRaw] = await Promise.all([
        apiGet<Conv[]>('/conversations'),
        SecureStore.getItemAsync('sg_user'),
        SecureStore.getItemAsync('sg_membership'),
      ]);
      const rows = Array.isArray(data) ? data : [];
      setConvs(rows);
      if (userRaw) { try { setUser(JSON.parse(userRaw)); } catch {} }
      if (membershipRaw) { try { const membership = JSON.parse(membershipRaw); if (membership.role === 'SUPPLIER') setActiveRole('SUPPLIER'); else setActiveRole('BUYER'); } catch {} }
      if (active.current && !rows.some(item => item.id === active.current)) setActiveId('');
      setError('');
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : 'Unable to load conversations.');
    } finally { setLoading(false); setRefreshing(false); }
  }, []);

  const loadMessages = useCallback(async (id: string, quiet = false) => {
    if (!id) { setMessages([]); return; }
    try {
      const data = await apiGet<Msg[]>(`/conversations/${id}/messages`);
      if (active.current !== id) return;
      const rows = Array.isArray(data) ? data : [];
      setMessages(rows);
      setThreadError('');
      void loadConvs(true);
    } catch (e) {
      if (!quiet) setThreadError(e instanceof Error ? e.message : 'Unable to load messages.');
    }
  }, [loadConvs]);

  useEffect(() => { void loadConvs(); }, [loadConvs]);
  useEffect(() => {
    stickToBottom.current = true;
    if (!activeId) { setMessages([]); return; }
    void loadMessages(activeId);
  }, [activeId, loadMessages]);
  useRealtimeRefresh(loadConvs, ['message:new', 'order:created']);
  useRealtimeRefresh(() => {
    if (activeId) return loadMessages(activeId, true);
  }, ['connection:restored']);

  useEffect(() => {
    return subscribeRealtime(payload => {
      if (payload.topic !== 'message:new' || !payload.data) return;
      const incoming = payload.data as Msg;
      if (!incoming?.id || !incoming.conversationId) return;
      if (active.current === incoming.conversationId) {
        setMessages(current => (current.some(m => m.id === incoming.id) ? current : [...current, incoming]));
        stickToBottom.current = true;
      }
      void loadConvs(true);
    });
  }, [loadConvs]);

  const send = async () => {
    const body = draft.trim();
    if (!body || !activeId || sending) return;
    const id = activeId;
    const temp: Msg = { id: `local-${Date.now()}`, conversationId: id, senderUserId: user?.id || '', body, createdAt: new Date().toISOString() };
    setDraft('');
    stickToBottom.current = true;
    setMessages(value => [...value, temp]);
    setSending(true);
    setThreadError('');
    try {
      const saved = await apiPost<Msg>(`/conversations/${id}/messages`, { body });
      setMessages(value => value.map(message => message.id === temp.id ? saved : message));
      void loadConvs(true);
    } catch (e) {
      setMessages(value => value.filter(message => message.id !== temp.id));
      setDraft(body);
      setThreadError(e instanceof Error ? e.message : 'Message could not be sent.');
    } finally { setSending(false); }
  };

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const visibleConversations = useMemo(() => {
    const query = search.trim().toLowerCase();
    return convs.filter(item => {
      const org = otherOrg(item);
      const matchesUnread = !unreadOnly || (item.unreadCount || 0) > 0;
      const latest = item.messages?.[0]?.body || '';
      const matchesSearch = !query || [org.name, org.city || '', latest, item.linkedOrder?.poNumber || '', item.linkedOrder?.item || ''].join(' ').toLowerCase().includes(query);
      return matchesUnread && matchesSearch;
    });
  }, [convs, search, unreadOnly]);

  const handleOpenConversation = useCallback((id: string) => {
    setActiveId(id);
  }, []);

  const renderConversation = useCallback(
    ({ item }: { item: Conv }) => (
      <MemoConversationCard item={item} org={otherOrg(item)} onPress={handleOpenConversation} />
    ),
    [handleOpenConversation, otherOrg],
  );

  const renderMessage = useCallback(
    ({ item }: { item: Msg }) => {
      const mine = !!user?.id && item.senderUserId === user.id;
      return <MemoMessageRow item={item} mine={mine} />;
    },
    [user?.id],
  );

  const keyExtractorById = useCallback((item: { id: string }) => item.id, []);

  return <View style={s.screen}>
    <AppHeader role={activeRole} activeSection="chat" isBack={!!conversation} onBack={() => { setActiveId(''); void loadConvs(true); }} title={conversation ? otherOrg(conversation).name : undefined} showLogo={!conversation} showCart={false} />
    {!conversation ? <View style={s.inbox}>
      <FlatList
        style={s.inboxScroll}
        contentContainerStyle={s.inboxContent}
        data={loading || error ? [] : visibleConversations}
        keyExtractor={keyExtractorById}
        renderItem={renderConversation}
        ItemSeparatorComponent={ChatItemSeparator}
        keyboardShouldPersistTaps="handled"
        windowSize={7}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void loadConvs(true); }} tintColor={P} />}
        ListHeaderComponent={<>
          <View style={s.headingBlock}>
            <Text style={s.title}>Chats</Text>
          </View>
          <View style={s.searchRow}>
            <View style={s.searchBox}>
              <MaterialCommunityIcons name="magnify" size={23} color="#737D8D" />
              <TextInput value={search} onChangeText={setSearch} placeholder="Search chats, suppliers, orders..." placeholderTextColor="#8B93A1" style={s.searchInput} returnKeyType="search" />
              {!!search && <Pressable onPress={() => setSearch('')}><MaterialCommunityIcons name="close-circle" size={18} color="#8B93A1" /></Pressable>}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Toggle unread chat filter" onPress={() => setUnreadOnly(value => !value)} style={[s.filterButton, unreadOnly && s.filterButtonActive]}>
              <MaterialCommunityIcons name="tune-variant" size={23} color={unreadOnly ? '#FFFFFF' : P} />
            </Pressable>
          </View>
        </>}
        ListEmptyComponent={
          loading ? <ListSkeleton count={4} />
            : error ? <View style={s.state}><Text style={s.error}>{error}</Text><Pressable style={s.retry} onPress={() => void loadConvs()}><Text style={s.retryText}>Try again</Text></Pressable></View>
            : <View style={s.emptyState}>
              <View style={s.emptyIllustration}><MaterialCommunityIcons name="chat-processing-outline" size={64} color="#8B5CF6" /></View>
              <Text style={s.emptyTitle}>{convs.length ? 'No matching conversations' : 'No Conversations Yet'}</Text>
              <Text style={s.emptyDescription}>{convs.length ? 'Try a different search or turn off the unread filter.' : 'Start a conversation with suppliers to negotiate quotes and track orders.'}</Text>
            </View>
        }
      />
    </View> : <KeyboardAvoidingView style={s.thread} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        ref={list}
        style={{ flex: 1 }}
        contentContainerStyle={s.msgList}
        data={messages}
        keyExtractor={keyExtractorById}
        renderItem={renderMessage}
        keyboardShouldPersistTaps="handled"
        windowSize={9}
        initialNumToRender={16}
        maxToRenderPerBatch={12}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews={Platform.OS === 'android'}
        scrollEventThrottle={100}
        onScroll={({ nativeEvent }) => { const { contentOffset, contentSize, layoutMeasurement } = nativeEvent; stickToBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 90; }}
        onContentSizeChange={() => { if (stickToBottom.current) list.current?.scrollToEnd({ animated: false }); }}
        ListEmptyComponent={<View style={s.state}><MaterialCommunityIcons name="forum-outline" size={34} color="#A0A7B2" /><Text style={s.muted}>Send a message to start communicating.</Text></View>}
      />
      {!!threadError && <Text style={s.threadError}>{threadError}</Text>}
      <View style={s.composer}>
        <TextInput accessibilityLabel="Message" value={draft} onChangeText={setDraft} placeholder="Type a message or milestone update..." placeholderTextColor={ui.muted} style={s.input} multiline maxLength={5000} />
        <Pressable accessibilityRole="button" accessibilityLabel="Send message" onPress={() => void send()} disabled={!draft.trim() || sending} style={[s.send, !draft.trim() && s.disabled]}>{sending ? <ActivityIndicator color="#FFFFFF" /> : <MaterialCommunityIcons name="send" size={23} color="#FFFFFF" />}</Pressable>
      </View>
    </KeyboardAvoidingView>}
    {!keyboardVisible && !conversation && <AppBottomNav role={activeRole} activeSection="chat" onNavigate={section => section === 'home' ? router.replace(activeRole === 'SUPPLIER' ? '/workspace?role=SUPPLIER' as any : '/workspace?role=BUYER' as any) : section === 'chat' ? setActiveId('') : router.replace({ pathname: activeRole === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section } } as any)} />}
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F8FC' },
  inbox: { flex: 1 },
  inboxScroll: { flex: 1 },
  inboxContent: { paddingHorizontal: 14, paddingTop: 15, paddingBottom: 18, flexGrow: 1 },
  headingBlock: { marginBottom: 17 },
  title: { fontSize: 25, lineHeight: 31, fontWeight: '800', color: '#101828' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 17 },
  searchBox: { flex: 1, minWidth: 0, height: 54, backgroundColor: '#FFFFFF', borderRadius: 28, borderWidth: 1, borderColor: '#ECECF2', paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 1 },
  searchInput: { flex: 1, minWidth: 0, paddingVertical: 0, fontSize: 14, color: '#202939' },
  filterButton: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#ECECF2', alignItems: 'center', justifyContent: 'center', elevation: 1 },
  filterButtonActive: { backgroundColor: P, borderColor: P },
  chatList: { gap: 8 },
  chatCard: { minHeight: 103, borderRadius: 19, borderWidth: 1, borderColor: '#ECECF2', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 1 },
  avatar: { width: 70, height: 70, borderRadius: 17, backgroundColor: '#F1E8FF', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  chatBody: { flex: 1, minWidth: 0, gap: 7 },
  chatTop: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameWrap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 4 },
  chatName: { flexShrink: 1, fontSize: 15, fontWeight: '800', color: '#151A33' },
  categoryPill: { borderRadius: 15, paddingHorizontal: 10, paddingVertical: 5 },
  inquiryPill: { backgroundColor: '#E1F0FF' },
  orderPill: { backgroundColor: '#E2F7E9' },
  samplePill: { backgroundColor: '#FFF0DB' },
  categoryText: { fontSize: 11, fontWeight: '800' },
  inquiryText: { color: '#165B91' },
  orderText: { color: '#16734A' },
  sampleText: { color: '#A85A0A' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  preview: { flex: 1, minWidth: 0, fontSize: 13, color: '#687386' },
  chatTime: { fontSize: 11, color: '#788293' },
  bottomMeta: { minHeight: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  city: { flex: 1, fontSize: 11, color: '#8A93A2' },
  unreadBadge: { minWidth: 21, height: 21, paddingHorizontal: 6, borderRadius: 11, backgroundColor: '#16A765', alignItems: 'center', justifyContent: 'center' },
  unreadText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  state: { minHeight: 190, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  muted: { fontSize: 13, color: '#7A8493', textAlign: 'center', lineHeight: 19 },
  emptyState: { flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 36, gap: 14 },
  emptyIllustration: { width: 170, height: 170, borderRadius: 85, backgroundColor: '#F3ECFF', alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  emptyTitle: { fontSize: 21, lineHeight: 27, fontWeight: '800', color: '#172033', textAlign: 'center' },
  emptyDescription: { maxWidth: 310, fontSize: 15, lineHeight: 23, color: '#737D8D', textAlign: 'center' },
  findSuppliersButton: { minHeight: 54, minWidth: 220, paddingHorizontal: 24, borderRadius: 28, backgroundColor: P, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 12, elevation: 3 },
  findSuppliersText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  empty: { fontSize: 16, fontWeight: '800', color: '#273244' },
  error: { fontSize: 13, color: '#B42318', textAlign: 'center' },
  retry: { backgroundColor: ui.accentSoft, paddingHorizontal: 17, paddingVertical: 10, borderRadius: 11 },
  retryText: { fontSize: 13, fontWeight: '700', color: P },
  thread: { flex: 1, backgroundColor: ui.surfaceMuted },
  msgList: { paddingHorizontal: 14, paddingVertical: 16, gap: 13, flexGrow: 1 },
  msgRow: { width: '100%', flexDirection: 'row' },
  right: { justifyContent: 'flex-end' },
  left: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '94%', minWidth: 110, paddingHorizontal: 14, paddingTop: 13, paddingBottom: 9, borderRadius: 21 },
  mine: { backgroundColor: P, borderBottomRightRadius: 7 },
  theirs: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: ui.border, borderBottomLeftRadius: 7 },
  sender: { fontSize: 13, fontWeight: '700', color: '#5B13C8', marginBottom: 5 },
  msgText: { fontSize: 15, lineHeight: 23, color: ui.ink },
  msgTime: { fontSize: 10, color: ui.muted, textAlign: 'right', marginTop: 7 },
  threadError: { color: '#B42318', fontSize: 12, paddingHorizontal: 14, paddingBottom: 5 },
  composer: { minHeight: 68, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: ui.border, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, minHeight: 50, maxHeight: 110, borderWidth: 1, borderColor: '#E4E5E9', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15, color: ui.ink, backgroundColor: '#FFFFFF' },
  send: { width: 53, height: 53, borderRadius: 27, backgroundColor: P, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.55 },
});
