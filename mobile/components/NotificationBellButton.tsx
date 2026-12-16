import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { useNotifications } from '../context/NotificationsContext';
import { formatBadgeCount } from '../lib/notifications';

export default function NotificationBellButton() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { unreadCount, isOpen, toggleSidebar } = useNotifications();
  const badgeText = formatBadgeCount(unreadCount);

  return (
    <TouchableOpacity
      onPress={toggleSidebar}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={
        unreadCount > 0
          ? `Obavještenja, ${unreadCount} nepročitanih`
          : 'Otvori obavještenja'
      }
      style={[styles.button, isOpen && styles.buttonActive]}
    >
      <Ionicons
        name={unreadCount > 0 || isOpen ? 'notifications' : 'notifications-outline'}
        size={20}
        color={isOpen ? Colors.primary : Colors.text}
      />
      {unreadCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badgeText}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    button: {
      width: 38,
      height: 38,
      borderRadius: 19,
      marginRight: 14,
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonActive: {
      backgroundColor: Colors.primarySoft,
      borderColor: Colors.primary,
    },
    badge: {
      position: 'absolute',
      top: -4,
      right: -4,
      minWidth: 19,
      height: 19,
      borderRadius: 999,
      paddingHorizontal: 5,
      backgroundColor: Colors.accent,
      borderWidth: 2,
      borderColor: Colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: {
      color: '#FFFFFF',
      fontSize: 10,
      fontWeight: '900',
      includeFontPadding: false,
    },
  });
