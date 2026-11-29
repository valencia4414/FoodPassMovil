// src/screens/SecurityScreen.tsx
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Modal,
  FlatList,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { Colors, BorderRadius } from '../theme/colors';
import { apiClient } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';

const AUTO_LOGOUT_KEY = 'foodpass_auto_logout_30m';

interface ActiveSession {
  id: number;
  plataforma: 'mobile' | 'web' | string;
  dispositivo: string;
  sistema_operativo: string;
  navegador: string;
  created_at: string;
  is_current: boolean;
}

interface LoginHistoryItem {
  id: number;
  dispositivo: string;
  plataforma: string;
  fecha_inicio: string;
}

function formatDateTime(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const SecurityScreen = ({ navigation }: any) => {
  const { logout } = useAuth();

  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [history, setHistory] = useState<LoginHistoryItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [sessionsModalVisible, setSessionsModalVisible] = useState(false);
  const [historyModalVisible, setHistoryModalVisible] = useState(false);

  const [autoLogoutEnabled, setAutoLogoutEnabled] = useState(false);

  const loadAutoLogoutPref = useCallback(async () => {
    try {
      let val: string | null = null;
      if (Platform.OS === 'web') {
        val = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTO_LOGOUT_KEY) : null;
      } else {
        val = await SecureStore.getItemAsync(AUTO_LOGOUT_KEY);
      }
      setAutoLogoutEnabled(val === 'true');
    } catch {
      setAutoLogoutEnabled(false);
    }
  }, []);

  const handleToggleAutoLogout = async (nextVal: boolean) => {
    setAutoLogoutEnabled(nextVal);
    try {
      if (Platform.OS === 'web') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(AUTO_LOGOUT_KEY, String(nextVal));
        }
      } else {
        await SecureStore.setItemAsync(AUTO_LOGOUT_KEY, String(nextVal));
      }
    } catch (err) {
      console.error('[SecurityScreen] Error guardando preferencia de inactividad:', err);
    }
  };

  const fetchSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await apiClient.get('/security/sessions');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setSessions(res.data.data);
      }
    } catch (err) {
      console.error('[SecurityScreen] Error cargando sesiones:', err);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiClient.get('/security/login-history');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setHistory(res.data.data);
      }
    } catch (err) {
      console.error('[SecurityScreen] Error cargando historial:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    void loadAutoLogoutPref();
    void fetchSessions();
  }, [loadAutoLogoutPref, fetchSessions]);

  const handleCloseSession = async (session: ActiveSession) => {
    try {
      await apiClient.delete(`/security/sessions/${session.id}`);
      if (session.is_current) {
        setSessionsModalVisible(false);
        await logout();
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== session.id));
    } catch {
      Alert.alert('Error', 'No se pudo cerrar la sesión seleccionada.');
    }
  };

  const handleCloseOtherSessions = async () => {
    try {
      await apiClient.delete('/security/sessions/others/all');
      setSessions((prev) => prev.filter((s) => s.is_current));
      Alert.alert('Listo', 'Se cerraron todas las demás sesiones activas.');
    } catch {
      Alert.alert('Error', 'No se pudieron cerrar las demás sesiones.');
    }
  };

  const SecurityOption = ({
    icon,
    title,
    subtitle,
    onPress,
    hasSwitch,
    switchValue,
    onSwitchChange,
  }: any) => (
    <TouchableOpacity
      style={styles.optionItem}
      onPress={onPress}
      disabled={hasSwitch}
      activeOpacity={0.7}
    >
      <View style={styles.iconContainer}>
        <MaterialIcons name={icon} size={22} color={Colors.primary} />
      </View>

      <View style={styles.textContainer}>
        <Text style={styles.optionTitle}>{title}</Text>
        {subtitle && <Text style={styles.optionSubtitle}>{subtitle}</Text>}
      </View>

      {hasSwitch ? (
        <Switch
          value={switchValue}
          onValueChange={onSwitchChange}
          trackColor={{ false: Colors.outlineVariant, true: Colors.primaryContainer }}
          thumbColor={Colors.surfaceContainerLowest}
        />
      ) : (
        <MaterialIcons name="chevron-right" size={24} color={Colors.onSurfaceVariant} />
      )}
    </TouchableOpacity>
  );

  const activeCountText =
    sessions.length === 1
      ? '1 dispositivo conectado ahora'
      : `${sessions.length} dispositivos conectados ahora`;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backButton}
          activeOpacity={0.7}
        >
          <MaterialIcons name="arrow-back-ios" size={20} color={Colors.primary} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Seguridad</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* SECCIÓN 1: DISPOSITIVOS */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dispositivos y Sesiones</Text>
          <View style={styles.card}>
            <SecurityOption
              icon="devices"
              title="Sesiones Activas"
              subtitle={activeCountText}
              onPress={() => {
                void fetchSessions();
                setSessionsModalVisible(true);
              }}
            />
            <View style={styles.separator} />
            <SecurityOption
              icon="history"
              title="Historial de Inicios"
              subtitle="Fecha, hora y dispositivo de tus últimos accesos"
              onPress={() => {
                void fetchHistory();
                setHistoryModalVisible(true);
              }}
            />
          </View>
        </View>

        {/* SECCIÓN 2: PRIVACIDAD */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Privacidad</Text>
          <View style={styles.card}>
            <SecurityOption
              icon="timer"
              title="Cierre automático por inactividad"
              subtitle={autoLogoutEnabled ? 'Activado (30 minutos)' : 'Desactivado'}
              hasSwitch
              switchValue={autoLogoutEnabled}
              onSwitchChange={handleToggleAutoLogout}
            />
          </View>
        </View>

        <Text style={styles.footerText}>FoodPass App v2.4.1 — Conexión segura</Text>
      </ScrollView>

      {/* MODAL: SESIONES ACTIVAS */}
      <Modal visible={sessionsModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Sesiones Activas</Text>
              <TouchableOpacity onPress={() => setSessionsModalVisible(false)}>
                <MaterialIcons name="close" size={24} color={Colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            {loadingSessions ? (
              <ActivityIndicator size="large" color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : sessions.length === 0 ? (
              <Text style={styles.emptyModalText}>No hay sesiones activas registradas.</Text>
            ) : (
              <FlatList
                data={sessions}
                keyExtractor={(item) => String(item.id)}
                style={{ maxHeight: 340 }}
                renderItem={({ item }) => (
                  <View style={styles.sessionItem}>
                    <View style={styles.sessionIcon}>
                      <MaterialIcons
                        name={item.plataforma === 'web' ? 'computer' : 'smartphone'}
                        size={22}
                        color={Colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.sessionDevice}>{item.navegador}</Text>
                        {item.is_current && (
                          <View style={styles.currentBadge}>
                            <Text style={styles.currentBadgeText}>Actual</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.sessionMeta}>
                        {item.sistema_operativo} · {item.plataforma === 'web' ? 'Web' : 'Móvil'}
                      </Text>
                      <Text style={styles.sessionDate}>{formatDateTime(item.created_at)}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.closeSessionBtn}
                      onPress={() => handleCloseSession(item)}
                    >
                      <Text style={styles.closeSessionBtnText}>Cerrar sesión</Text>
                    </TouchableOpacity>
                  </View>
                )}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
              />
            )}

            {sessions.some((s) => !s.is_current) && (
              <TouchableOpacity
                style={styles.closeAllBtn}
                onPress={handleCloseOtherSessions}
                activeOpacity={0.8}
              >
                <Text style={styles.closeAllBtnText}>Cerrar todas las demás sesiones</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* MODAL: HISTORIAL DE INICIOS */}
      <Modal visible={historyModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Historial de Inicios</Text>
              <TouchableOpacity onPress={() => setHistoryModalVisible(false)}>
                <MaterialIcons name="close" size={24} color={Colors.onSurfaceVariant} />
              </TouchableOpacity>
            </View>

            {loadingHistory ? (
              <ActivityIndicator size="large" color={Colors.primary} style={{ marginVertical: 24 }} />
            ) : history.length === 0 ? (
              <Text style={styles.emptyModalText}>Aún no hay inicios de sesión registrados.</Text>
            ) : (
              <FlatList
                data={history}
                keyExtractor={(item) => String(item.id)}
                style={{ maxHeight: 360 }}
                renderItem={({ item }) => (
                  <View style={styles.sessionItem}>
                    <View style={styles.sessionIcon}>
                      <MaterialIcons
                        name={item.plataforma === 'web' ? 'computer' : 'smartphone'}
                        size={20}
                        color={Colors.primary}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sessionDevice}>
                        {item.dispositivo || (item.plataforma === 'web' ? 'Navegador Web' : 'App Móvil')}
                      </Text>
                      <Text style={styles.sessionDate}>{formatDateTime(item.fecha_inicio)}</Text>
                    </View>
                  </View>
                )}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    paddingLeft: 6,
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.onSurface,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.onSurfaceVariant,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  textContainer: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.onSurface,
  },
  optionSubtitle: {
    fontSize: 12,
    color: Colors.onSurfaceVariant,
    marginTop: 2,
  },
  separator: {
    height: 1,
    backgroundColor: Colors.surfaceContainer,
    marginHorizontal: 16,
  },
  footerText: {
    textAlign: 'center',
    fontSize: 12,
    color: Colors.onSurfaceVariant,
    marginTop: 10,
    opacity: 0.7,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 31, 5, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: BorderRadius.xl,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.onSurface,
  },
  emptyModalText: {
    textAlign: 'center',
    color: Colors.onSurfaceVariant,
    paddingVertical: 24,
    fontSize: 14,
  },
  sessionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  sessionIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sessionDevice: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.onSurface,
  },
  sessionMeta: {
    fontSize: 12,
    color: Colors.onSurfaceVariant,
    marginTop: 1,
  },
  sessionDate: {
    fontSize: 11,
    color: Colors.onSurfaceVariant,
    marginTop: 2,
  },
  currentBadge: {
    backgroundColor: Colors.surfaceContainerLow,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  currentBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.primary,
  },
  closeSessionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: Colors.surfaceContainerLow,
  },
  closeSessionBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.error,
  },
  closeAllBtn: {
    marginTop: 16,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  closeAllBtnText: {
    color: Colors.onPrimary,
    fontWeight: '700',
    fontSize: 14,
  },
});

export default SecurityScreen;
