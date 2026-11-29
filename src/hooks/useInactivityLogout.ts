// src/hooks/useInactivityLogout.ts
import { useEffect, useRef, useCallback } from 'react';
import { AppState, AppStateStatus, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const AUTO_LOGOUT_KEY = 'foodpass_auto_logout_30m';
const INACTIVITY_MS = 30 * 60 * 1000; // 30 minutos

export function useInactivityLogout(onLogout: () => void) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enabledRef = useRef<boolean>(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetTimer = useCallback(() => {
    if (!enabledRef.current) return;
    clearTimer();
    timerRef.current = setTimeout(() => {
      onLogout();
    }, INACTIVITY_MS);
  }, [clearTimer, onLogout]);

  // Leer preferencia al montar y suscribirse a cambios de AppState
  useEffect(() => {
    if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;

    let mounted = true;

    const init = async () => {
      const val = await SecureStore.getItemAsync(AUTO_LOGOUT_KEY);
      if (!mounted) return;
      enabledRef.current = val === 'true';
      if (enabledRef.current) {
        resetTimer();
      }
    };

    void init();

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (!enabledRef.current) return;
      if (nextState === 'active') {
        // App volvió al frente — reiniciar el timer
        resetTimer();
      } else if (nextState === 'background' || nextState === 'inactive') {
        // App pasó al fondo — detener el timer (el backend manejará sesiones caducadas)
        clearTimer();
      }
    });

    return () => {
      mounted = false;
      clearTimer();
      subscription.remove();
    };
  }, [clearTimer, resetTimer]);

  // Permite que pantallas llamen a resetTimer en cada interacción significativa
  return { resetTimer };
}
