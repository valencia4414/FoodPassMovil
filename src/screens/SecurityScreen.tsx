// src/screens/SecurityScreen.tsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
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
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { Colors, BorderRadius } from '../theme/colors';
import { apiClient } from '../services/apiClient';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import PasswordField from '../components/shared/inputs/PasswordField';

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

  // Estado del formulario en línea para cambiar contraseña (Acceso y Cuenta)
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current) {
        clearTimeout(collapseTimerRef.current);
      }
    };
  }, []);

  const resetPasswordForm = () => {
    setNewPassword('');
    setConfirmPassword('');
    setPasswordError(null);
    setPasswordSuccess(null);
  };

  const handleTogglePasswordForm = () => {
    if (collapseTimerRef.current) {
      clearTimeout(collapseTimerRef.current);
      collapseTimerRef.current = null;
    }
    setShowPasswordForm((prev) => {
      const next = !prev;
      if (!next) {
        resetPasswordForm();
      } else {
        setPasswordError(null);
        setPasswordSuccess(null);
      }
      return next;
    });
  };

  const hasMinLength = newPassword.length >= 8;
  const hasUpperCase = /[A-Z]/.test(newPassword);
  const hasLowerCase = /[a-z]/.test(newPassword);
  const hasSpecialChar = /[^A-Za-z0-9\s]/.test(newPassword);
  const doPasswordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const passwordRules = [
    { label: 'Mínimo 8 caracteres', valid: hasMinLength },
    { label: 'Al menos una letra mayúscula', valid: hasUpperCase },
    { label: 'Al menos una letra minúscula', valid: hasLowerCase },
    { label: 'Al menos un carácter especial (@, #, $, !, *)', valid: hasSpecialChar },
    { label: 'Las contraseñas coinciden', valid: doPasswordsMatch },
  ];

  const handleChangePassword = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    setPasswordError(null);
    setPasswordSuccess(null);

    if (!hasMinLength) {
      setPasswordError('La nueva contraseña debe tener mínimo 8 caracteres.');
      return;
    }
    if (!hasUpperCase) {
      setPasswordError('La nueva contraseña debe incluir al menos una letra mayúscula.');
      return;
    }
    if (!hasLowerCase) {
      setPasswordError('La nueva contraseña debe incluir al menos una letra minúscula.');
      return;
    }
    if (!hasSpecialChar) {
      setPasswordError('La nueva contraseña debe incluir al menos un carácter especial (ej: @, #, $, !, *).');
      return;
    }
    if (!doPasswordsMatch) {
      setPasswordError('La confirmación no coincide con la nueva contraseña.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await authService.changePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess(res?.message || '¡Contraseña actualizada correctamente!');

      collapseTimerRef.current = setTimeout(() => {
        setShowPasswordForm(false);
        setPasswordSuccess(null);
      }, 1800);
    } catch (err: any) {
      setPasswordError(err?.message || 'No se pudo actualizar la contraseña.');
    } finally {
      setIsChangingPassword(false);
    }
  };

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
    rightIcon = 'chevron-right',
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
        <MaterialIcons name={rightIcon} size={24} color={Colors.onSurfaceVariant} />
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

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* SECCIÓN 1: ACCESO Y CUENTA */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Acceso y Cuenta</Text>
            <View style={styles.card}>
              <SecurityOption
                icon="lock-outline"
                title="Cambiar Contraseña"
                subtitle="Actualiza tu clave de acceso "
                onPress={handleTogglePasswordForm}
                rightIcon={showPasswordForm ? 'expand-less' : 'expand-more'}
              />

              {showPasswordForm && (
                <View style={styles.inlinePasswordContainer}>
                  <View style={styles.inlineDivider} />

                  {passwordError ? (
                    <View style={styles.alertBoxError}>
                      <MaterialIcons name="error-outline" size={18} color={Colors.error} />
                      <Text style={styles.alertTextError}>{passwordError}</Text>
                    </View>
                  ) : null}

                  {passwordSuccess ? (
                    <View style={styles.alertBoxSuccess}>
                      <MaterialIcons name="check-circle" size={18} color={Colors.tertiary} />
                      <Text style={styles.alertTextSuccess}>{passwordSuccess}</Text>
                    </View>
                  ) : null}

                  <PasswordField
                    label="NUEVA CONTRASEÑA"
                    placeholder="Mín. 8 caracteres, mayús., minús. y símbolo"
                    value={newPassword}
                    onChangeText={(text) => {
                      setNewPassword(text);
                      if (passwordError) setPasswordError(null);
                    }}
                  />

                  <PasswordField
                    label="CONFIRMAR NUEVA CONTRASEÑA"
                    placeholder="Repite la nueva contraseña"
                    value={confirmPassword}
                    onChangeText={(text) => {
                      setConfirmPassword(text);
                      if (passwordError) setPasswordError(null);
                    }}
                  />

                  <View style={styles.rulesRow}>
                    {passwordRules.map((rule) => (
                      <View key={rule.label} style={styles.ruleItem}>
                        <MaterialIcons
                          name={rule.valid ? 'check-circle' : 'radio-button-unchecked'}
                          size={15}
                          color={rule.valid ? Colors.tertiary : Colors.onSurfaceVariant}
                        />
                        <Text style={[styles.ruleText, rule.valid && styles.ruleTextValid]}>
                          {rule.label}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={styles.formActionsRow}>
                    <TouchableOpacity
                      style={styles.cancelPasswordBtn}
                      onPress={handleTogglePasswordForm}
                      disabled={isChangingPassword}
                      activeOpacity={0.75}
                    >
                      <Text style={styles.cancelPasswordBtnText}>Cancelar</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.savePasswordBtn,
                        isChangingPassword && styles.savePasswordBtnDisabled,
                      ]}
                      onPress={handleChangePassword}
                      disabled={isChangingPassword}
                      activeOpacity={0.85}
                    >
                      {isChangingPassword ? (
                        <ActivityIndicator size="small" color={Colors.onPrimary} />
                      ) : (
                        <>
                          <MaterialIcons name="check" size={18} color={Colors.onPrimary} />
                          <Text style={styles.savePasswordBtnText}>Guardar</Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </View>

          {/* SECCIÓN 2: DISPOSITIVOS */}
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

          {/* SECCIÓN 3: PRIVACIDAD */}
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
      </KeyboardAvoidingView>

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
  inlinePasswordContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  inlineDivider: {
    height: 1,
    backgroundColor: Colors.surfaceContainer,
    marginBottom: 14,
  },
  alertBoxError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.errorContainer,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  alertTextError: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: Colors.onErrorContainer,
  },
  alertBoxSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  alertTextSuccess: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: Colors.tertiary,
  },
  rulesRow: {
    gap: 6,
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  ruleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ruleText: {
    fontSize: 12,
    color: Colors.onSurfaceVariant,
  },
  ruleTextValid: {
    color: Colors.tertiary,
    fontWeight: '600',
  },
  formActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelPasswordBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.surfaceContainer,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelPasswordBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.onSurfaceVariant,
  },
  savePasswordBtn: {
    flex: 1.4,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 12,
    borderRadius: BorderRadius.xl,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savePasswordBtnDisabled: {
    opacity: 0.7,
  },
  savePasswordBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.onPrimary,
  },
});

export default SecurityScreen;
