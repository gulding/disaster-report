import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getCategory, ModerationLabels, type Report } from '../constants/Categories';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import StatusBadge from './StatusBadge';
import CategoryIcon from './CategoryIcon';
import { supabase } from '../lib/supabase';

interface Props {
  report: Report;
  onPress: () => void;
}

export default function ReportCard({ report, onPress }: Props) {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const category = getCategory(report.kategorija);

  let photoUrl: string | null = null;
  if (report.photos && report.photos.length > 0) {
    const { data } = supabase.storage.from('report-photos').getPublicUrl(report.photos[0]);
    photoUrl = data.publicUrl;
  }

  const dateStr = new Date(report.created_at).toLocaleDateString('bs-BA');
  const modStatus = report.moderation_status;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.85}>
      {photoUrl && <Image source={{ uri: photoUrl }} style={styles.thumbnail} />}
      <View style={styles.content}>
        <View style={styles.header}>
          <CategoryIcon categoryId={report.kategorija} size="sm" />
          <View style={styles.headerText}>
            <Text style={styles.categoryName} numberOfLines={1}>
              {category.name}
            </Text>
            <Text style={styles.date}>{dateStr}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textSecondary} />
        </View>

        <Text style={styles.description} numberOfLines={2}>
          {report.opis}
        </Text>

        {report.adresa ? (
          <View style={styles.addressRow}>
            <Ionicons name="location-outline" size={14} color={Colors.primary} />
            <Text style={styles.addressText} numberOfLines={1}>
              {report.adresa}
            </Text>
          </View>
        ) : null}

        <View style={styles.footer}>
          <StatusBadge status={report.status} />
          {(report.confirmations_count ?? 0) > 0 && (
            <View style={styles.confirmPill}>
              <Ionicons name="thumbs-up" size={12} color={Colors.primary} />
              <Text style={styles.confirmText}>{report.confirmations_count}</Text>
            </View>
          )}
          {modStatus && modStatus !== 'approved' && (
            <View
              style={[
                styles.modPill,
                { backgroundColor: Colors.moderation[modStatus] + '20' },
              ]}
            >
              <Text
                style={[
                  styles.modPillText,
                  { color: Colors.moderation[modStatus] },
                ]}
              >
                {ModerationLabels[modStatus]}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: Colors.card,
      borderRadius: 22,
      marginBottom: 14,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#0B1F18',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.07,
      shadowRadius: 10,
      elevation: 2,
    },
    thumbnail: {
      width: '100%',
      height: 148,
    },
    content: {
      padding: 15,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 10,
    },
    headerText: {
      flex: 1,
    },
    categoryName: {
      fontSize: 15,
      fontWeight: '800',
      color: Colors.text,
    },
    date: {
      fontSize: 12,
      color: Colors.textSecondary,
      marginTop: 1,
    },
    description: {
      fontSize: 14,
      color: Colors.text,
      lineHeight: 20,
      marginBottom: 8,
    },
    addressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginBottom: 10,
    },
    addressText: {
      flex: 1,
      fontSize: 12,
      color: Colors.textSecondary,
      fontWeight: '600',
    },
    confirmPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 999,
      backgroundColor: Colors.primarySoft,
    },
    confirmText: {
      fontSize: 11,
      fontWeight: '800',
      color: Colors.primary,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 8,
    },
    modPill: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 999,
    },
    modPillText: {
      fontSize: 11,
      fontWeight: '700',
    },
  });
