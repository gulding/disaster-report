import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Image,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import { supabase } from '../../lib/supabase';
import { fetchReportById, fetchReportHistory } from '../../lib/reportsApi';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import {
  Categories,
  ModerationLabels,
  Priorities,
  Statuses,
  type Report,
  type ReportStatus,
  type StatusHistoryEntry,
} from '../../constants/Categories';
import StatusBadge from '../../components/StatusBadge';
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
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const reportId = Array.isArray(id) ? id[0] : id;

  const [report, setReport] = useState<Report | null>(null);
  const [history, setHistory] = useState<StatusHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!reportId) {
        setLoading(false);
        return;
      }
      try {
        const [data, hist] = await Promise.all([
          fetchReportById(reportId),
          fetchReportHistory(reportId),
        ]);
        if (active) {
          setReport(data);
          setHistory(hist);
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
  }, [reportId]);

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

  const category = Categories.find((c) => c.id === report.kategorija);
  const priority = Priorities.find((p) => p.id === report.prioritet);
  const dateStr = new Date(report.created_at).toLocaleString('bs-BA');
  const modStatus = report.moderation_status;
  const institutionName =
    report.nadlezna_institucija || category?.institution || 'Nadležna općinska služba';

  return (
    <ScrollView style={styles.container}>
      <Stack.Screen options={{ title: 'Detalji prijave' }} />

      <View style={styles.mapContainer}>
        <SinglePinMapView
          latitude={report.latitude}
          longitude={report.longitude}
          pinColor={category?.color}
          style={styles.map}
        />
      </View>

      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.categoryIcon}>{category?.icon}</Text>
          <Text style={[styles.categoryName, { color: category?.color || Colors.text }]}>
            {category?.name || report.kategorija}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <StatusBadge status={report.status} />
          <View style={styles.priorityBadge}>
            <Text style={styles.priorityText}>
              {priority?.label || report.prioritet}
            </Text>
          </View>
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

        <Text style={styles.dateText}>
          Prijavljeno: {dateStr} • {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
        </Text>

        <View style={styles.institutionCard}>
          <Text style={styles.institutionLabel}>Nadležna institucija</Text>
          <Text style={styles.institutionValue}>{institutionName}</Text>
        </View>

        <View style={styles.divider} />

        <Text style={styles.sectionTitle}>Opis</Text>
        <Text style={styles.description}>{report.opis}</Text>

        {report.photos && report.photos.length > 0 && (
          <>
            <View style={styles.divider} />
            <Text style={styles.sectionTitle}>Fotografije</Text>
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
          </>
        )}

        {history.length > 0 && (
          <>
            <View style={styles.divider} />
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
          </>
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
    },
    mapContainer: {
      height: 220,
      width: '100%',
    },
    map: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    },
    content: {
      padding: 16,
      paddingBottom: 32,
      backgroundColor: Colors.card,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      marginTop: -20,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 16,
    },
    categoryIcon: {
      fontSize: 28,
      marginRight: 10,
    },
    categoryName: {
      fontSize: 22,
      fontWeight: 'bold',
    },
    metaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      marginBottom: 10,
      gap: 10,
    },
    priorityBadge: {
      backgroundColor: Colors.surfaceAlt,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    priorityText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: Colors.textSecondary,
    },
    moderationBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 12,
    },
    moderationText: {
      fontSize: 12,
      fontWeight: 'bold',
    },
    dateText: {
      fontSize: 12,
      color: Colors.textSecondary,
      marginBottom: 12,
    },
    institutionCard: {
      backgroundColor: Colors.background,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: 10,
      padding: 12,
    },
    institutionLabel: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      color: Colors.textSecondary,
      marginBottom: 3,
    },
    institutionValue: {
      fontSize: 14,
      fontWeight: '600',
      color: Colors.text,
    },
    divider: {
      height: 1,
      backgroundColor: Colors.border,
      marginVertical: 16,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: Colors.text,
      marginBottom: 8,
    },
    description: {
      fontSize: 16,
      color: Colors.text,
      lineHeight: 24,
    },
    photoScroll: {
      flexDirection: 'row',
      marginTop: 10,
    },
    photo: {
      width: width * 0.7,
      height: 200,
      borderRadius: 12,
      marginRight: 10,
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
      borderRadius: 10,
      padding: 10,
    },
    timelineTransition: {
      fontSize: 13,
      fontWeight: '700',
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
