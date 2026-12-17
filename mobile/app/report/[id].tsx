import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
  Dimensions,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';
import {
  fetchReportById,
  fetchReportHistory,
  hasUserConfirmedReport,
  toggleReportConfirmation,
} from '../../lib/reportsApi';
import { useAuth } from '../../context/AuthContext';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import {
  getCategory,
  ModerationLabels,
  Priorities,
  Statuses,
  type Report,
  type ReportStatus,
  type StatusHistoryEntry,
} from '../../constants/Categories';
import StatusBadge from '../../components/StatusBadge';
import StatusStepper from '../../components/StatusStepper';
import CategoryIcon from '../../components/CategoryIcon';
import { SinglePinMapView } from '../../components/AppMap';

const { width } = Dimensions.get('window');

function formatStatusLabel(status: string | null): string {
  if (!status) return '—';
  if (status in Statuses) {
    return Statuses[status as ReportStatus];
  }
  return status;
}

export default function ReportDetailScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { user, refreshSession } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const reportId = Array.isArray(id) ? id[0] : id;

  const [report, setReport] = useState<Report | null>(null);
  const [history, setHistory] = useState<StatusHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!reportId) {
        setLoading(false);
        return;
      }
      try {
        const [data, hist, alreadyConfirmed] = await Promise.all([
          fetchReportById(reportId),
          fetchReportHistory(reportId),
          user?.id ? hasUserConfirmedReport(reportId, user.id) : Promise.resolve(false),
        ]);
        if (active) {
          setReport(data);
          setHistory(hist);
          setConfirmed(alreadyConfirmed);
        }
      } catch (error) {
        console.error('Error fetching report:', error);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [reportId, user?.id]);

  const handleToggleConfirm = async () => {
    if (!report || confirming) return;
    setConfirming(true);
    try {
      const activeUser = user ?? (await refreshSession());
      if (!activeUser) {
        Alert.alert('Greška', 'Nije moguće uspostaviti sesiju.');
        return;
      }
      const result = await toggleReportConfirmation(report.id, activeUser.id, confirmed);
      setConfirmed(result.confirmed);
      setReport((prev) =>
        prev
          ? {
              ...prev,
              confirmations_count: Math.max(0, (prev.confirmations_count ?? 0) + result.delta),
            }
          : prev
      );
    } catch (err) {
      Alert.alert('Obavijest', err instanceof Error ? err.message : 'Potvrda nije uspjela.');
    } finally {
      setConfirming(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (!report) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.notFoundText}>Prijava nije pronađena.</Text>
      </View>
    );
  }

  const category = getCategory(report.kategorija);
  const priority = Priorities.find((p) => p.id === report.prioritet);
  const dateStr = new Date(report.created_at).toLocaleString('bs-BA');
  const modStatus = report.moderation_status;
  const institutionName =
    report.nadlezna_institucija || category.institution || 'Nadležna općinska služba';

  return (
    <ScrollView style={styles.container}>
      <Stack.Screen options={{ title: 'Detalji prijave' }} />

      <View style={styles.mapContainer}>
        <SinglePinMapView
          latitude={report.latitude}
          longitude={report.longitude}
          pinColor={category.color}
          style={styles.map}
        />
      </View>

      <View style={styles.sheet}>
        <View style={styles.header}>
          <CategoryIcon categoryId={report.kategorija} size="lg" />
          <View style={styles.headerCol}>
            <Text style={styles.categoryName}>{category.name}</Text>
            <Text style={styles.dateText}>
              {dateStr} • {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <StatusBadge status={report.status} />
          {priority && (
            <View
              style={[
                styles.priorityBadge,
                { backgroundColor: priority.color + '1D' },
              ]}
            >
              <Text style={[styles.priorityText, { color: priority.color }]}>
                Prioritet: {priority.label}
              </Text>
            </View>
          )}
          {modStatus && modStatus !== 'approved' && (
            <View
              style={[
                styles.moderationBadge,
                { backgroundColor: Colors.moderation[modStatus] + '22' },
              ]}
            >
              <Text
                style={[
                  styles.moderationText,
                  { color: Colors.moderation[modStatus] },
                ]}
              >
                {ModerationLabels[modStatus]}
              </Text>
            </View>
          )}
        </View>

        {/* Horizontal 3-Step Bento Progress Bar */}
        <View style={styles.sectionBlock}>
          <StatusStepper status={report.status} />
        </View>

        {/* Citizen Confirmation ("Potvrdi problem") Button */}
        <TouchableOpacity
          style={[styles.confirmButton, confirmed && styles.confirmButtonActive]}
          onPress={() => void handleToggleConfirm()}
          disabled={confirming}
          activeOpacity={0.85}
        >
          <Ionicons
            name={confirmed ? 'thumbs-up' : 'thumbs-up-outline'}
            size={18}
            color={confirmed ? Colors.primaryText : Colors.primary}
          />
          <Text style={[styles.confirmButtonText, confirmed && styles.confirmButtonTextActive]}>
            {confirmed ? 'Potvrdili ste ovaj problem' : 'Potvrdi da problem postoji'}
          </Text>
          <View style={[styles.confirmCountBadge, confirmed && styles.confirmCountBadgeActive]}>
            <Text style={[styles.confirmCountText, confirmed && styles.confirmCountTextActive]}>
              {report.confirmations_count ?? 0}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Readable Address Bento Tile */}
        {(report.adresa || report.opcina) && (
          <View style={styles.institutionCard}>
            <View style={styles.instIcon}>
              <Ionicons name="location-outline" size={20} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.institutionLabel}>
                {report.opcina ? `Lokacija • ${report.opcina}` : 'Lokacija'}
              </Text>
              <Text style={styles.institutionValue}>
                {report.adresa || `${report.latitude.toFixed(5)}, ${report.longitude.toFixed(5)}`}
              </Text>
            </View>
          </View>
        )}

        {/* Responsible Institution Bento Tile */}
        <View style={styles.institutionCard}>
          <View style={styles.instIcon}>
            <Ionicons name="business-outline" size={20} color={Colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.institutionLabel}>Nadležna institucija</Text>
            <Text style={styles.institutionValue}>{institutionName}</Text>
          </View>
        </View>

        {/* Description Bento Tile */}
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Opis problema</Text>
          <Text style={styles.description}>{report.opis}</Text>
        </View>

        {report.photos && report.photos.length > 0 && (
          <View style={styles.sectionBlock}>
            <Text style={styles.sectionTitle}>Fotografije ({report.photos.length})</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.photoScroll}
            >
              {report.photos.map((photo: string, index: number) => {
                const { data } = supabase.storage
                  .from('report-photos')
                  .getPublicUrl(photo);
                return (
                  <Image
                    key={index}
                    source={{ uri: data.publicUrl }}
                    style={styles.photo}
                  />
                );
              })}
            </ScrollView>
          </View>
        )}

        {history.length > 0 && (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>Historija statusa</Text>
            <View style={styles.timeline}>
              {history.map((entry, idx) => (
                <View key={entry.id} style={styles.timelineItem}>
                  <View style={styles.timelineRail}>
                    <View style={styles.timelineDot} />
                    {idx < history.length - 1 && <View style={styles.timelineLine} />}
                  </View>
                  <View style={styles.timelineCard}>
                    <Text style={styles.timelineTransition}>
                      {formatStatusLabel(entry.old_status)} → {formatStatusLabel(entry.new_status)}
                    </Text>
                    <Text style={styles.timelineDate}>
                      {new Date(entry.changed_at).toLocaleString('bs-BA')}
                    </Text>
                    {entry.komentar ? (
                      <Text style={styles.timelineComment}>{entry.komentar}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    centerContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: Colors.background,
      padding: 20,
    },
    notFoundText: {
      color: Colors.text,
      fontSize: 16,
      fontWeight: '600',
    },
    mapContainer: {
      height: 230,
      width: '100%',
    },
    map: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    sheet: {
      padding: 18,
      paddingBottom: 38,
      backgroundColor: Colors.background,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      marginTop: -24,
      gap: 14,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    headerCol: {
      flex: 1,
    },
    categoryName: {
      fontSize: 21,
      fontWeight: '900',
      color: Colors.text,
      letterSpacing: -0.3,
    },
    dateText: {
      fontSize: 12,
      color: Colors.textSecondary,
      marginTop: 3,
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    },
    priorityBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    priorityText: {
      fontSize: 12,
      fontWeight: '700',
    },
    moderationBadge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    moderationText: {
      fontSize: 12,
      fontWeight: '700',
    },
    sectionBlock: {
      gap: 8,
    },
    confirmButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      backgroundColor: Colors.primarySoft,
      borderWidth: 1,
      borderColor: Colors.primary + '55',
      borderRadius: 20,
      paddingVertical: 13,
      paddingHorizontal: 16,
    },
    confirmButtonActive: {
      backgroundColor: Colors.primary,
      borderColor: Colors.primary,
    },
    confirmButtonText: {
      fontSize: 14,
      fontWeight: '800',
      color: Colors.primary,
    },
    confirmButtonTextActive: {
      color: Colors.primaryText,
    },
    confirmCountBadge: {
      minWidth: 26,
      height: 24,
      borderRadius: 999,
      paddingHorizontal: 8,
      backgroundColor: Colors.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmCountBadgeActive: {
      backgroundColor: 'rgba(255,255,255,0.22)',
    },
    confirmCountText: {
      fontSize: 12,
      fontWeight: '900',
      color: Colors.primary,
    },
    confirmCountTextActive: {
      color: Colors.primaryText,
    },
    institutionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: 20,
      padding: 14,
    },
    instIcon: {
      width: 40,
      height: 40,
      borderRadius: 14,
      backgroundColor: Colors.primarySoft,
      justifyContent: 'center',
      alignItems: 'center',
    },
    institutionLabel: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      color: Colors.textSecondary,
      marginBottom: 2,
    },
    institutionValue: {
      fontSize: 14,
      fontWeight: '700',
      color: Colors.text,
    },
    infoCard: {
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: 22,
      padding: 16,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: Colors.text,
      marginBottom: 8,
    },
    description: {
      fontSize: 15,
      color: Colors.text,
      lineHeight: 23,
    },
    photoScroll: {
      flexDirection: 'row',
    },
    photo: {
      width: width * 0.72,
      height: 210,
      borderRadius: 20,
      marginRight: 12,
    },
    timeline: {
      marginTop: 4,
    },
    timelineItem: {
      flexDirection: 'row',
      gap: 12,
      marginBottom: 12,
    },
    timelineRail: {
      alignItems: 'center',
      width: 14,
    },
    timelineDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      backgroundColor: Colors.primary,
      marginTop: 5,
    },
    timelineLine: {
      flex: 1,
      width: 2,
      backgroundColor: Colors.border,
      marginTop: 4,
    },
    timelineCard: {
      flex: 1,
      backgroundColor: Colors.background,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: 16,
      padding: 12,
    },
    timelineTransition: {
      fontSize: 13,
      fontWeight: '800',
      color: Colors.text,
    },
    timelineDate: {
      fontSize: 11,
      color: Colors.textSecondary,
      marginTop: 2,
    },
    timelineComment: {
      fontSize: 13,
      color: Colors.text,
      marginTop: 6,
      lineHeight: 19,
    },
  });
