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
        <Text style={styles.emptyText}>Prijavite se da biste vidjeli svoje prijave.</Text>
        <Text style={styles.linkText} onPress={() => router.push('/profile')}>
          Idi na Profil
        </Text>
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
          <Text style={styles.anonBannerText}>
            Koristite anonimnu sesiju. Prijavite se ili kreirajte račun kako biste trajno sačuvali svoje prijave.
          </Text>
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
            <Text style={styles.emptyText}>Nemate prijava. Prijavite prvi problem!</Text>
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
      backgroundColor: Colors.primary + '18',
      borderBottomWidth: 1,
      borderBottomColor: Colors.primary + '40',
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
    anonBannerText: {
      color: Colors.text,
      fontSize: 13,
      lineHeight: 18,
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
    emptyText: {
      fontSize: 16,
      color: Colors.textSecondary,
      textAlign: 'center',
      marginBottom: 10,
    },
    linkText: {
      color: Colors.primary,
      fontSize: 16,
      fontWeight: 'bold',
    },
  });
