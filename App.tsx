import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import AppNavigator from './src/navigation/AppNavigator';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { NotificationsProvider } from './src/context/NotificationsContext';
import PushNotificationRegistration from './src/components/PushNotificationRegistration';
import { useInactivityLogout } from './src/hooks/useInactivityLogout';

function AppContent() {
  const { logout } = useAuth();
  useInactivityLogout(logout);
  return (
    <>
      <PushNotificationRegistration />
      <StatusBar style="dark" />
      <AppNavigator />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NotificationsProvider>
          <AppContent />
        </NotificationsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}