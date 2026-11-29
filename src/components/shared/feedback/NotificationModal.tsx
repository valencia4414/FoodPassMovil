// src/components/shared/feedback/NotificationModal.tsx
import React, { useEffect } from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity, FlatList, Pressable } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { Colors, BorderRadius, Typography, Shadows } from '../../../theme/colors';
import { useNotifications, AppNotification } from '../../../context/NotificationsContext';

interface NotificationModalProps {
  visible: boolean;
  onClose: () => void;
}

function getIconForType(tipo: string): keyof typeof MaterialIcons.glyphMap {
  switch (tipo) {
    case 'canje_exitoso':
      return 'check-circle';
    case 'canje_rechazado':
      return 'cancel';
    case 'menu':
      return 'restaurant-menu';
    default:
      return 'notifications';
  }
}

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Hace un momento';
  if (diffMins < 60) return `Hace ${diffMins} min`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  return `Hace ${diffDays} día${diffDays > 1 ? 's' : ''}`;
}

export default function NotificationModal({ visible, onClose }: NotificationModalProps) {
  const { enabled, notifications, refresh, markAllAsRead } = useNotifications();

  useEffect(() => {
    if (visible && enabled) {
      void refresh().then(() => markAllAsRead());
    }
  }, [visible, enabled, refresh, markAllAsRead]);

  if (!enabled) {
    return null;
  }

  return (
    <Modal visible={visible} transparent animationType="fade">
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={styles.modalContent} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={Typography.titleLg}>Notificaciones</Text>
            <TouchableOpacity onPress={onClose}>
              <MaterialIcons name="close" size={24} color={Colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>

          {notifications.length === 0 ? (
            <View style={styles.emptyState}>
              <MaterialIcons name="notifications-none" size={40} color={Colors.onSurfaceVariant} />
              <Text style={styles.emptyText}>No tienes notificaciones aún</Text>
            </View>
          ) : (
            <FlatList
              data={notifications}
              keyExtractor={(item: AppNotification) => String(item.id)}
              renderItem={({ item }) => (
                <View style={styles.notifItem}>
                  <View style={styles.iconBadge}>
                    <MaterialIcons
                      name={getIconForType(item.tipo)}
                      size={20}
                      color={item.tipo === 'canje_rechazado' ? Colors.error : Colors.primary}
                    />
                  </View>
                  <View style={styles.textContainer}>
                    {item.titulo ? <Text style={styles.title}>{item.titulo}</Text> : null}
                    <Text style={styles.message}>{item.mensaje}</Text>
                    <Text style={styles.time}>{formatRelativeTime(item.created_at)}</Text>
                  </View>
                </View>
              )}
              ItemSeparatorComponent={() => <View style={styles.separator} />}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 31, 5, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: BorderRadius.xxxl,
    padding: 20,
    maxHeight: '60%',
    ...Shadows.modal,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 10,
  },
  emptyText: {
    ...Typography.bodyMd,
    color: Colors.onSurfaceVariant,
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.surfaceContainerLow,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  textContainer: { flex: 1 },
  title: { ...Typography.titleSm, color: Colors.onSurface, fontWeight: '700', marginBottom: 2 },
  message: { ...Typography.bodyMd, color: Colors.onSurface },
  time: { ...Typography.labelMd, color: Colors.onSurfaceVariant, marginTop: 4 },
  separator: {
    height: 1,
    backgroundColor: Colors.surfaceContainerHigh,
  },
});
