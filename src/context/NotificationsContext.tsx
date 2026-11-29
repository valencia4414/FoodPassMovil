import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Alert, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { apiClient } from '../services/apiClient';
import { useAuth } from './AuthContext';
import {
  getPushNotificationsEnabled,
  setPushNotificationsEnabled as togglePushService,
} from '../services/pushNotificationService';

export interface AppNotification {
  id: number;
  tipo: string;
  titulo: string;
  mensaje: string;
  leida: number | boolean;
  created_at: string;
}

interface NotificationsContextType {
  enabled: boolean;
  setEnabled: (value: boolean) => Promise<void>;
  notifications: AppNotification[];
  unreadCount: number;
  markAllAsRead: () => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationsContext = createContext<NotificationsContextType>({
  enabled: true,
  setEnabled: async () => {},
  notifications: [],
  unreadCount: 0,
  markAllAsRead: async () => {},
  refresh: async () => {},
});

// Referencia global para que setNotificationHandler respete el estado en tiempo real
let isNotificationsEnabledGlobal = true;
export function getNotificationsEnabledSync(): boolean {
  return isNotificationsEnabledGlobal;
}

export const NotificationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuth, userData } = useAuth();
  const [enabled, setEnabledState] = useState<boolean>(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const refresh = useCallback(async () => {
    if (!isAuth || !isNotificationsEnabledGlobal) {
      setNotifications([]);
      return;
    }
    try {
      const response = await apiClient.get('/notificaciones');
      if (response.data?.success && Array.isArray(response.data.data)) {
        setNotifications(response.data.data);
      }
    } catch (error) {
      console.error('[NotificationsContext] Error cargando notificaciones:', error);
    }
  }, [isAuth]);

  const markAllAsRead = useCallback(async () => {
    if (!isAuth || !isNotificationsEnabledGlobal) return;
    try {
      await apiClient.patch('/notificaciones/leer');
      setNotifications((prev) => prev.map((n) => ({ ...n, leida: 1 })));
    } catch (error) {
      console.error('[NotificationsContext] Error marcando como leídas:', error);
    }
  }, [isAuth]);

  // Restaurar preferencia al iniciar sesión
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      if (!isAuth) {
        if (mounted) {
          setNotifications([]);
        }
        return;
      }

      const storedEnabled =
        Platform.OS === 'ios' || Platform.OS === 'android'
          ? await getPushNotificationsEnabled()
          : true;

      isNotificationsEnabledGlobal = storedEnabled;
      if (mounted) {
        setEnabledState(storedEnabled);
      }

      if (storedEnabled) {
        await refresh();
      } else if (mounted) {
        setNotifications([]);
      }
    };

    void init();
    return () => {
      mounted = false;
    };
  }, [isAuth, userData?.id, refresh]);

  // Escuchar notificaciones entrantes cuando la app está abierta
  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;

    const subscription = Notifications.addNotificationReceivedListener(() => {
      if (isNotificationsEnabledGlobal) {
        void refresh();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [refresh]);

  const setEnabled = useCallback(
    async (nextValue: boolean) => {
      if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
        isNotificationsEnabledGlobal = nextValue;
        setEnabledState(nextValue);
        if (nextValue) {
          await refresh();
        } else {
          setNotifications([]);
        }
        return;
      }

      const result = await togglePushService(nextValue);
      if (nextValue && !result) {
        isNotificationsEnabledGlobal = false;
        setEnabledState(false);
        setNotifications([]);
        Alert.alert(
          'Notificaciones no habilitadas',
          'No se otorgaron permisos para recibir notificaciones. Puedes habilitarlas en la configuración del dispositivo.'
        );
        return;
      }

      isNotificationsEnabledGlobal = nextValue;
      setEnabledState(nextValue);

      if (nextValue) {
        await refresh();
      } else {
        setNotifications([]);
      }
    },
    [refresh]
  );

  const unreadCount = notifications.filter((n) => !n.leida).length;

  return (
    <NotificationsContext.Provider
      value={{
        enabled,
        setEnabled,
        notifications,
        unreadCount,
        markAllAsRead,
        refresh,
      }}
    >
      {children}
    </NotificationsContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationsContext);
