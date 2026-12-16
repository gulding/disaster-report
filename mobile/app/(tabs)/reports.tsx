import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import { useAuth } from '../../context/AuthContext';
import ReportCard from '../../components/ReportCard';
import type { Report } from '../../constants/Categories';
import { fetchUserReports } from '../../lib/reportsApi';
import { router, useFocusEffect } from 'expo-router';

export default function ReportsScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { user, isAnonymous, authReady } = useAuth();

  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadReports = useCallback(async () => {
    if (!authReady) return;
    if (!user) {
      setReports([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await fetchUserReports(user.id);
      setReports(data);
    } catch (error) {
      console.error('Error fetching reports:', error);
    } finally {
      setLoading(false);
    }
  }, [authReady, user]);

  useFocusEffect(
    useCallback(() => {
      loadReports();
    }, [loadReports])
  );

  const onRefresh = async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      const data = await fetchUserReports(user.id);
      setReports(data);
    } catch (error) {
      console.error('Error refreshing reports:', error);
    } finally {
      setRefreshing(false);
    }
  };

  if (!authReady || (loading && !refreshing)) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.centerContainer}>
        <View style={styles.emptyCard}>
          <Ionicons name="document-text-outline" size={40} color={Colors.primary} />
          <Text style={styles.emptyTitle}>Nema aktivne sesije</Text>
          <Text style={styles.emptyText}>Prijavite se da biste vidjeli svoje prijave.</Text>
          <TouchableOpacity style={styles.ctaButton} onPress={() => router.push('/profile')}>
            <Text style={styles.ctaText}>Idi na Profil</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {isAnonymous && (
        <TouchableOpacity
          style={styles.anonBanner}
          onPress={() => router.push('/profile')}
          activeOpacity={0.85}
        >
          <View style={styles.anonIcon}>
            <Ionicons name="shield-checkmark" size={18} color={Colors.primary} />
          </View>
          <Text style={styles.anonBannerText}>
            Anonimna sesija: prijavite se ili kreirajte račun da trajno sačuvate svoje prijave.
          </Text>
          <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
        </TouchableOpacity>
      )}

      <FlatList
        data={reports}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
        renderItem={({ item }) => (
          <ReportCard
            report={item}
            onPress={() => router.push(`/report/${item.id}`)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.centerContainer}>
            <View style={styles.emptyCard}>
              <Ionicons name="leaf-outline" size={38} color={Colors.primary} />
              <Text style={styles.emptyTitle}>Još nemate prijava</Text>
              <Text style={styles.emptyText}>
                Pomozite svojoj zajednici — prijavite prvi problem u nekoliko sekundi.
              </Text>
              <TouchableOpacity style={styles.ctaButton} onPress={() => router.push('/')}>
                <Text style={styles.ctaText}>Nova prijava</Text>
              </TouchableOpacity>
            </View>
          </View>
        }
      />
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    anonBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.primary + '44',
      borderRadius: 20,
      marginHorizontal: 16,
      marginTop: 12,
      padding: 12,
    },
    anonIcon: {
      width: 32,
      height: 32,
      borderRadius: 11,
      backgroundColor: Colors.primarySoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    anonBannerText: {
      flex: 1,
      color: Colors.text,
      fontSize: 12.5,
      lineHeight: 17,
      fontWeight: '500',
    },
    list: {
      padding: 16,
      flexGrow: 1,
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 20,
      backgroundColor: Colors.background,
    },
    emptyCard: {
      width: '100%',
      backgroundColor: Colors.card,
      borderRadius: 24,
      padding: 28,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: Colors.border,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '800',
      color: Colors.text,
      marginTop: 12,
    },
    emptyText: {
      fontSize: 14,
      color: Colors.textSecondary,
      textAlign: 'center',
      marginTop: 6,
      marginBottom: 18,
      lineHeight: 20,
    },
    ctaButton: {
      backgroundColor: Colors.primary,
      paddingHorizontal: 22,
      paddingVertical: 12,
      borderRadius: 16,
    },
    ctaText: {
      color: Colors.primaryText,
      fontSize: 14,
      fontWeight: '800',
    },
  });
