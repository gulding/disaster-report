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
import { useOfflineQueue } from '../../context/OfflineQueueContext';
import ReportCard from '../../components/ReportCard';
import CategoryIcon from '../../components/CategoryIcon';
import { getCategory, type Report } from '../../constants/Categories';
import { fetchUserReports } from '../../lib/reportsApi';
import { router, useFocusEffect } from 'expo-router';

export default function ReportsScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { user, isAnonymous, authReady } = useAuth();
  const { drafts, syncing, syncDrafts, removeDraft } = useOfflineQueue();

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
        ListHeaderComponent={
          drafts.length > 0 ? (
            <View style={styles.draftsSection}>
              <View style={styles.draftsHeader}>
                <View style={styles.draftsTitleRow}>
                  <Ionicons name="cloud-offline" size={16} color={Colors.accent} />
                  <Text style={styles.draftsTitle}>Offline skice ({drafts.length})</Text>
                </View>
                <TouchableOpacity
                  style={styles.syncAllBtn}
                  onPress={() =>
                    void syncDrafts().then(({ sent }) => {
                      if (sent > 0) void loadReports();
                    })
                  }
                  disabled={syncing}
                >
                  <Text style={styles.syncAllText}>
                    {syncing ? 'Slanje...' : 'Pošalji sve'}
                  </Text>
                </TouchableOpacity>
              </View>

              {drafts.map((draft) => {
                const cat = getCategory(draft.category);
                return (
                  <View key={draft.id} style={styles.draftCard}>
                    <View style={styles.draftTop}>
                      <CategoryIcon categoryId={draft.category} size="sm" />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.draftCat}>{cat.name}</Text>
                        <Text style={styles.draftDesc} numberOfLines={2}>
                          {draft.description}
                        </Text>
                        {draft.lastError ? (
                          <Text style={styles.draftError} numberOfLines={2}>
                            {draft.lastError}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <View style={styles.draftActions}>
                      <TouchableOpacity
                        style={styles.draftRetryBtn}
                        disabled={syncing}
                        onPress={() =>
                          void syncDrafts(draft.id).then(({ sent }) => {
                            if (sent > 0) void loadReports();
                          })
                        }
                      >
                        <Text style={styles.draftRetryText}>Pokušaj poslati</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.draftDeleteBtn}
                        onPress={() => void removeDraft(draft.id)}
                      >
                        <Ionicons name="trash-outline" size={15} color={Colors.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : undefined
        }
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
    draftsSection: {
      marginBottom: 16,
      gap: 10,
    },
    draftsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    draftsTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    draftsTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: Colors.text,
    },
    syncAllBtn: {
      backgroundColor: Colors.accent,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    syncAllText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    draftCard: {
      backgroundColor: Colors.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: Colors.accent + '55',
      padding: 13,
      gap: 10,
    },
    draftTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
    },
    draftCat: {
      fontSize: 14,
      fontWeight: '800',
      color: Colors.text,
    },
    draftDesc: {
      fontSize: 12.5,
      color: Colors.textSecondary,
      marginTop: 2,
    },
    draftError: {
      fontSize: 11.5,
      color: Colors.error,
      marginTop: 4,
      fontWeight: '600',
    },
    draftActions: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    draftRetryBtn: {
      backgroundColor: Colors.primarySoft,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 999,
    },
    draftRetryText: {
      color: Colors.primary,
      fontSize: 12,
      fontWeight: '800',
    },
    draftDeleteBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: Colors.errorSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
