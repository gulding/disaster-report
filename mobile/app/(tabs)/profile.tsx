import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import { useTheme, type ThemeType } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { router } from 'expo-router';

const THEME_OPTIONS: { id: ThemeType; label: string; icon: 'sunny-outline' | 'moon-outline' | 'phone-portrait-outline' }[] = [
  { id: 'light', label: 'Svijetli', icon: 'sunny-outline' },
  { id: 'dark', label: 'Tamni', icon: 'moon-outline' },
  { id: 'system', label: 'Sistem', icon: 'phone-portrait-outline' },
];

export default function ProfileScreen() {
  const Colors = useThemeColors();
  const { theme, setTheme } = useTheme();
  const { user, isAnonymous, authReady, signOutToAnonymous } = useAuth();
  const styles = getStyles(Colors);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await signOutToAnonymous();
    } finally {
      setLoggingOut(false);
    }
  };

  const renderThemeSelector = () => (
    <View style={styles.bentoCard}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.iconBox}>
          <Ionicons name="color-palette-outline" size={20} color={Colors.primary} />
        </View>
        <View>
          <Text style={styles.cardTitle}>Izgled aplikacije</Text>
          <Text style={styles.cardSub}>Bento Civic Soft tema</Text>
        </View>
      </View>

      <View style={styles.themeOptions}>
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id;
          return (
            <TouchableOpacity
              key={opt.id}
              style={[styles.themeBtn, active && styles.themeBtnActive]}
              onPress={() => setTheme(opt.id)}
              activeOpacity={0.85}
            >
              <Ionicons
                name={opt.icon}
                size={16}
                color={active ? Colors.primary : Colors.textSecondary}
              />
              <Text style={[styles.themeBtnText, active && styles.themeBtnTextActive]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );

  if (!authReady) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {isAnonymous ? (
        <View style={styles.bentoCard}>
          <View style={styles.heroIconWrap}>
            <Ionicons name="person-add" size={30} color={Colors.primary} />
          </View>
          <Text style={styles.title}>Vaš građanski profil</Text>
          <Text style={styles.subtitle}>
            Kreirajte račun ili se prijavite da trajno sačuvate prijave i pratite njihov status sa bilo kojeg uređaja.
          </Text>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => router.push('/login')}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>Prijava</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => router.push('/register')}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryButtonText}>Registracija</Text>
          </TouchableOpacity>

          <View style={styles.infoBox}>
            <Ionicons name="shield-checkmark-outline" size={16} color={Colors.primary} />
            <Text style={styles.infoText}>
              Anonimne prijave sa ovog uređaja automatski se prenose na vaš račun pri prijavi ili registraciji.
            </Text>
          </View>
        </View>
      ) : (
        <View style={styles.bentoCard}>
          <View style={styles.profileHeader}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {(user?.email?.charAt(0) || 'K').toUpperCase()}
              </Text>
            </View>
            <Text style={styles.email}>{user?.email}</Text>
            <View style={styles.verifiedPill}>
              <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
              <Text style={styles.verifiedText}>Registrovan građanski račun</Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.logoutButton, loggingOut && styles.disabledButton]}
            onPress={handleLogout}
            disabled={loggingOut}
            activeOpacity={0.85}
          >
            {loggingOut ? (
              <ActivityIndicator color={Colors.error} />
            ) : (
              <View style={styles.logoutInner}>
                <Ionicons name="log-out-outline" size={18} color={Colors.error} />
                <Text style={styles.logoutText}>Odjavi se</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      )}

      {renderThemeSelector()}
    </ScrollView>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    content: {
      padding: 16,
      gap: 16,
      paddingBottom: 32,
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: Colors.background,
    },
    bentoCard: {
      backgroundColor: Colors.card,
      borderRadius: 24,
      padding: 20,
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#0B1F18',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
      elevation: 2,
    },
    heroIconWrap: {
      width: 60,
      height: 60,
      borderRadius: 20,
      backgroundColor: Colors.primarySoft,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center',
      marginBottom: 14,
    },
    title: {
      fontSize: 22,
      fontWeight: '800',
      color: Colors.text,
      marginBottom: 8,
      textAlign: 'center',
    },
    subtitle: {
      fontSize: 14,
      color: Colors.textSecondary,
      marginBottom: 22,
      textAlign: 'center',
      lineHeight: 20,
    },
    primaryButton: {
      backgroundColor: Colors.primary,
      paddingVertical: 15,
      borderRadius: 16,
      alignItems: 'center',
      marginBottom: 10,
    },
    primaryButtonText: {
      color: Colors.primaryText,
      fontSize: 16,
      fontWeight: '800',
    },
    secondaryButton: {
      backgroundColor: Colors.primarySoft,
      paddingVertical: 15,
      borderRadius: 16,
      alignItems: 'center',
    },
    secondaryButtonText: {
      color: Colors.primary,
      fontSize: 16,
      fontWeight: '800',
    },
    infoBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      marginTop: 18,
      backgroundColor: Colors.background,
      borderRadius: 14,
      padding: 12,
    },
    infoText: {
      flex: 1,
      fontSize: 12,
      color: Colors.textSecondary,
      lineHeight: 17,
    },
    profileHeader: {
      alignItems: 'center',
      paddingVertical: 8,
    },
    avatar: {
      width: 78,
      height: 78,
      borderRadius: 28,
      backgroundColor: Colors.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 14,
    },
    avatarText: {
      color: Colors.primaryText,
      fontSize: 32,
      fontWeight: '900',
    },
    email: {
      fontSize: 18,
      fontWeight: '800',
      color: Colors.text,
    },
    verifiedPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: Colors.primarySoft,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: 999,
      marginTop: 8,
    },
    verifiedText: {
      fontSize: 12,
      fontWeight: '700',
      color: Colors.primary,
    },
    logoutButton: {
      marginTop: 20,
      paddingVertical: 14,
      backgroundColor: Colors.errorSoft,
      borderRadius: 16,
      alignItems: 'center',
    },
    logoutInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    disabledButton: {
      opacity: 0.6,
    },
    logoutText: {
      color: Colors.error,
      fontSize: 15,
      fontWeight: '800',
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      marginBottom: 16,
    },
    iconBox: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: Colors.primarySoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    cardTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: Colors.text,
    },
    cardSub: {
      fontSize: 12,
      color: Colors.textSecondary,
    },
    themeOptions: {
      flexDirection: 'row',
      gap: 6,
      backgroundColor: Colors.background,
      borderRadius: 16,
      padding: 5,
    },
    themeBtn: {
      flex: 1,
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 11,
      borderRadius: 12,
    },
    themeBtnActive: {
      backgroundColor: Colors.card,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 4,
      elevation: 2,
    },
    themeBtnText: {
      fontSize: 13,
      color: Colors.textSecondary,
      fontWeight: '600',
    },
    themeBtnTextActive: {
      color: Colors.primary,
      fontWeight: '800',
    },
  });
