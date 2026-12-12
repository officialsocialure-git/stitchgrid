import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ui } from '@/theme/ui';
import { RealtimeProvider } from '@/contexts/RealtimeContext';
import { restoreSession } from '@/services/auth/sessionService';

function SessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const didRestore = useRef(false);

  useEffect(() => {
    if (didRestore.current) return;
    didRestore.current = true;

    let mounted = true;
    void (async () => {
      try {
        const session = await restoreSession();
        if (!mounted) return;
        if (session?.activeMembership?.role) {
          const role = session.activeMembership.role;
          if (role === 'BUYER') router.replace('/workspace?role=BUYER' as any);
          else if (role === 'SUPPLIER') router.replace('/workspace?role=SUPPLIER' as any);
          else if (role === 'ADMIN') router.replace('/workspace?role=ADMIN' as any);
        }
      } catch (error) {
        // A temporary network issue must not erase the locally stored session.
        console.warn('[AUTH] Session restore could not be verified:', error instanceof Error ? error.message : error);
      } finally {
        if (mounted) setReady(true);
      }
    })();

    return () => { mounted = false; };
  }, [router]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={ui.accent} />
      </View>
    );
  }

  return <>{children}</>;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <RealtimeProvider>
        <SessionGate>
          <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
        </SessionGate>
      </RealtimeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
});
