import { ui } from '@/theme/ui';
import { ListSkeleton } from '@/components/Skeleton';
import React, { memo, useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, DeviceEventEmitter, FlatList, Platform, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as SecureStore from 'expo-secure-store';
import { apiGet, apiPatch, apiRequest } from '@/services/api';
import { AppHeader } from '@/components/layout/AppHeader';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

const PURPLE = ui.accent;
type NotificationItem = { id: string; title: string; body: string; readAt?: string | null; createdAt: string };

const formatNotificationDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
};

const MemoNotificationCard = memo(function NotificationCard({
  item,
  role,
  onPress,
}: {
  item: NotificationItem;
  role: string;
  onPress: (item: NotificationItem) => void;
}) {
  const showQcAction = role === 'SUPPLIER' && /quality inspection action available/i.test(item.title);
  const showSampleSendAction = role === 'SUPPLIER' && /sample payment received/i.test(item.title) && /is (?:successful|paid)/i.test(item.body);
  const showProductionAction = role === 'SUPPLIER' && /sample approved/i.test(item.title);
  const showBuyerQuoteView = role === 'BUYER' && /new supplier quotation received/i.test(item.title);

  return (
    <Pressable onPress={() => onPress(item)} accessibilityRole="button" accessibilityLabel={`Open notification: ${item.title}`} style={[styles.card, !item.readAt && styles.unread]}>
      <View style={styles.icon}><MaterialCommunityIcons name="bell-outline" size={22} color={PURPLE} /></View>
      <View style={{ flex: 1 }}>
        <View style={styles.row}><Text style={styles.title}>{item.title}</Text>{!item.readAt && <View style={styles.dot} />}</View>
        <Text style={styles.body}>{item.body}</Text>
        <Text style={styles.date}>{formatNotificationDate(item.createdAt)}</Text>
        {showSampleSendAction && <Pressable accessibilityRole="button" accessibilityLabel="Make Sample" onPress={() => onPress(item)} style={({ pressed }) => [styles.productionAction, pressed && { opacity: 0.85 }]}><MaterialCommunityIcons name="hanger" size={17} color="#FFFFFF" /><Text style={styles.productionActionText}>Make Sample</Text><MaterialCommunityIcons name="arrow-right" size={17} color="#FFFFFF" /></Pressable>}
        {showQcAction && <Pressable accessibilityRole="button" accessibilityLabel="Submit for Quality Inspection" onPress={() => onPress(item)} style={({ pressed }) => [styles.productionAction, pressed && { opacity: 0.85 }]}><MaterialCommunityIcons name="shield-check-outline" size={17} color="#FFFFFF" /><Text style={styles.productionActionText}>Submit for Quality Inspection</Text><MaterialCommunityIcons name="arrow-right" size={17} color="#FFFFFF" /></Pressable>}
        {showProductionAction && <Pressable accessibilityRole="button" accessibilityLabel="Continue to Production" onPress={() => onPress(item)} style={({ pressed }) => [styles.productionAction, pressed && { opacity: 0.85 }]}><MaterialCommunityIcons name="factory" size={17} color="#FFFFFF" /><Text style={styles.productionActionText}>Continue to Production</Text><MaterialCommunityIcons name="arrow-right" size={17} color="#FFFFFF" /></Pressable>}
        {showBuyerQuoteView && <Pressable accessibilityRole="button" accessibilityLabel="View supplier quotation" onPress={() => onPress(item)} style={({ pressed }) => [styles.productionAction, pressed && { opacity: 0.85 }]}><MaterialCommunityIcons name="file-document-outline" size={17} color="#FFFFFF" /><Text style={styles.productionActionText}>View</Text><MaterialCommunityIcons name="arrow-right" size={17} color="#FFFFFF" /></Pressable>}
      </View>
      {!showProductionAction && !showQcAction && !showSampleSendAction && !showBuyerQuoteView && <MaterialCommunityIcons name="chevron-right" size={21} color={ui.muted} />}
    </Pressable>
  );
});

export default function BuyerNotificationsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [role, setRole] = useState('BUYER');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    try {
      const data = await apiGet<NotificationItem[]>('/notifications');
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    SecureStore.getItemAsync('sg_membership').then(raw => {
      if (!active || !raw) return;
      const membership = JSON.parse(raw);
      if (membership?.role) setRole(membership.role);
    }).catch(() => {});
    void load();
    return () => { active = false; };
  }, [load]);

  useRealtimeRefresh(load, ['notification:new']);

  const markAllRead = () => {
    if (!items.some(item => !item.readAt)) return;
    Alert.alert('Mark all as read?', 'All notifications will be marked as read.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Mark All Read', onPress: async () => {
        try {
          await apiPatch('/notifications/read-all', {});
          const readAt = new Date().toISOString();
          setItems(current => current.map(item => ({ ...item, readAt: item.readAt || readAt })));
          DeviceEventEmitter.emit('stitchgrid:notifications-updated');
        } catch (e) {
          Alert.alert('Unable to update', e instanceof Error ? e.message : 'Please try again.');
        }
      } },
    ]);
  };

  const clearAll = () => {
    if (!items.length) return;
    Alert.alert('Clear all notifications?', 'All your notifications will be permanently deleted. This action cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete All', style: 'destructive', onPress: async () => {
        try {
          await apiRequest('/notifications', { method: 'DELETE' });
          setItems([]);
          DeviceEventEmitter.emit('stitchgrid:notifications-updated');
        } catch (e) {
          Alert.alert('Unable to delete', e instanceof Error ? e.message : 'Please try again.');
        }
      } },
    ]);
  };

  const openNotification = useCallback(async (item: NotificationItem) => {
    try {
      if (!item.readAt) {
        await apiPatch(`/notifications/${item.id}/read`, {});
        setItems(current => current.map(value => value.id === item.id ? { ...value, readAt: new Date().toISOString() } : value));
        DeviceEventEmitter.emit('stitchgrid:notifications-updated');
      }
      const title = String(item.title || '').toLowerCase();
      const body = String(item.body || '');
      const rfqId = body.split('RFQ ID: ')[1]?.split('.')[0].trim() || undefined;
      const quotationId = body.split('Quotation ID: ')[1]?.split('.')[0].trim() || undefined;
      const poNumber = body.match(/PO\s*#?\s*([A-Za-z0-9-]+)/i)?.[1];
      const orderId = body.match(/Order ID:\\s*([^\\s.]+)/i)?.[1];
      const baseParams = { ...(poNumber ? { poNumber } : {}), ...(orderId ? { orderId } : {}) };
      if (role === 'SUPPLIER' && /quality inspection action available|qc report ready|qc approved|qc recheck/.test(title)) {
        router.push({ pathname: '/supplier/in-production', params: { qcPoNumber: poNumber || '' } } as any);
      } else if (role === 'SUPPLIER' && /sample payment received/i.test(title)) {
        router.push({ pathname: '/supplier/[section]', params: { section: 'samples', ...baseParams } } as any);
      } else if (role === 'SUPPLIER' && /sample approved/i.test(title)) {
        router.push({ pathname: '/supplier/in-production', params: { qcPoNumber: poNumber || '' } } as any);
      } else if (/sample/i.test(item.title)) {
        router.push({ pathname: role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section: 'samples', ...baseParams } } as any);
      } else if (/payment|refund/i.test(title)) {
        router.push({ pathname: role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section: 'payments', ...baseParams } } as any);
      } else if (/qc report|quality inspection|dispatch|shipment|delivery address/i.test(title)) {
        router.push({ pathname: role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section: 'tracking', ...baseParams } } as any);
      } else if (role === 'BUYER' && /new supplier quotation received/i.test(title) && rfqId) {
        router.push({ pathname: '/buyer/[section]', params: { section: 'offers', rfqId, ...(quotationId ? { quotationId } : {}) } } as any);
      } else if (/quotation|offer/i.test(title)) {
        router.push({ pathname: role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section: 'offers', ...baseParams } } as any);
      } else if (/rfq|request/i.test(title)) {
        router.push({ pathname: role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section: 'requests', ...baseParams } } as any);
      } else {
        router.push({ pathname: role === 'SUPPLIER' ? '/supplier/[section]' : '/buyer/[section]', params: { section: 'orders', ...baseParams } } as any);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to mark notification as read.');
    }
  }, [role, router]);

  const handlePressNotification = useCallback((item: NotificationItem) => {
    void openNotification(item);
  }, [openNotification]);

  const renderNotification = useCallback(
    ({ item }: { item: NotificationItem }) => (
      <MemoNotificationCard item={item} role={role} onPress={handlePressNotification} />
    ),
    [handlePressNotification, role],
  );

  const keyExtractorNotification = useCallback((item: NotificationItem) => item.id, []);

  const dateLabel = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <View style={styles.screen}>
      <AppHeader
        isBack
        role={role === 'SUPPLIER' ? 'SUPPLIER' : 'BUYER'}
        title="Notifications"
        showLogo
        rightAction={
          <Pressable
            onPress={() => void load()}
            style={{
              width: 48,
              height: 48,
              borderRadius: 19,
              backgroundColor: '#F5F0FF',
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: '#ECE5F9',
            }}
            accessibilityLabel="Refresh notifications"
            accessibilityRole="button"
          >
            <MaterialCommunityIcons name="refresh" size={20} color={ui.accent} />
          </Pressable>
        }
      />
      <FlatList
        data={loading || error ? [] : items}
        keyExtractor={keyExtractorNotification}
        contentContainerStyle={styles.content}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        updateCellsBatchingPeriod={50}
        windowSize={7}
        removeClippedSubviews={Platform.OS === 'android'}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); void load(true); }} tintColor={PURPLE} />}
        ListHeaderComponent={<>
          <Text style={styles.heading}>Your Updates</Text>
          <Text style={styles.subheading}>Order, sample and supplier activity from STITCHGRID.</Text>
          {items.length > 0 && <View style={styles.managementRow}>
            <Pressable onPress={markAllRead} disabled={!items.some(item => !item.readAt)} style={[styles.manageButton, !items.some(item => !item.readAt) && styles.manageButtonDisabled]}>
              <MaterialCommunityIcons name="check-all" size={16} color={ui.accent} />
              <Text style={styles.markReadText}>Mark All Read</Text>
            </Pressable>
            <Pressable onPress={clearAll} style={styles.clearButton}>
              <MaterialCommunityIcons name="delete-outline" size={16} color="#B42318" />
              <Text style={styles.clearText}>Clear All</Text>
            </Pressable>
          </View>}
        </>}
        ListEmptyComponent={
          loading ? <ListSkeleton count={5} />
          : error ? <View style={styles.state}><Text style={styles.error}>{error}</Text><Pressable style={styles.retry} onPress={() => void load()}><Text style={styles.retryText}>Try Again</Text></Pressable></View>
          : <View style={styles.state}><MaterialCommunityIcons name="bell-sleep-outline" size={36} color={ui.muted} /><Text style={styles.emptyTitle}>You're all caught up</Text><Text style={styles.muted}>New updates will appear here.</Text></View>
        }
        renderItem={renderNotification}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen:{flex:1,backgroundColor:ui.canvas},
  header:{minHeight:64,backgroundColor:ui.surface,borderBottomWidth:1,borderBottomColor:'#E9EAF0',paddingHorizontal:15,paddingBottom:7,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  back:{width:38,height:40,alignItems:'flex-start',justifyContent:'center'},
  refresh:{width:38,height:40,alignItems:'flex-end',justifyContent:'center'},
  headerTitle:{fontSize:17,fontWeight: '700',color:ui.ink},
  content:{padding:17,gap:12,width:'100%',maxWidth:840,alignSelf:'center'},
  heading:{fontSize:22,fontWeight: '700',color:ui.ink},
  subheading:{fontSize:14,color:ui.muted,lineHeight:21,marginBottom:8},
  managementRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:4,marginBottom:4},
  manageButton:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:9,paddingHorizontal:12,borderRadius:10,backgroundColor:'#F2ECFF'},
  manageButtonDisabled:{opacity:0.45},
  markReadText:{fontSize:12,fontWeight:'700',color:ui.accent},
  clearButton:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:9,paddingHorizontal:12,borderRadius:10,backgroundColor:'#FFF1F0'},
  clearText:{fontSize:12,fontWeight:'700',color:'#B42318'},
  card:{backgroundColor:ui.surface,borderWidth:1,borderColor:'#E5E8EE',borderRadius:16,padding:14,flexDirection:'row',alignItems:'flex-start',gap:11},
  productionAction:{marginTop:11,minHeight:40,paddingHorizontal:12,borderRadius:7,backgroundColor:ui.accent,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},
  productionActionText:{fontSize:13,fontWeight:'700',color:'#FFFFFF'},
  unread:{backgroundColor:'#F8F5FF',borderColor:'#DCCFF7'},
  icon:{width:40,height:40,borderRadius:13,backgroundColor:ui.accentSoft,alignItems:'center',justifyContent:'center'},
  row:{flexDirection:'row',alignItems:'center',gap:8},
  title:{fontSize:14,fontWeight: '700',color:'#202A37',flex:1},
  dot:{width:8,height:8,borderRadius:4,backgroundColor:PURPLE},
  body:{fontSize:13,color:'#667281',lineHeight:19,marginTop:4},
  date:{fontSize: 12,color:ui.muted,marginTop:7},
  state:{backgroundColor:ui.surface,borderRadius:17,padding:24,alignItems:'center',gap:10,marginTop:8},
  emptyTitle:{fontSize:16,fontWeight: '700',color:'#273244'},
  muted:{fontSize:13,color:ui.muted},
  error:{fontSize:13,color:'#B42318',textAlign:'center'},
  retry:{backgroundColor:ui.accentSoft,paddingHorizontal:17,paddingVertical:10,borderRadius:11},
  retryText:{fontSize:13,fontWeight: '700',color:PURPLE},
});
