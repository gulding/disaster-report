import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  type ViewStyle,
} from 'react-native';
import { getCategory, type Report } from '../constants/Categories';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import CategoryIcon from './CategoryIcon';
import StatusBadge from './StatusBadge';

export interface ReportsMapViewProps {
  reports: Report[];
  onSelectReport: (id: string) => void;
  style?: ViewStyle;
}

export function ReportsMapView({
  reports,
  onSelectReport,
  style,
}: ReportsMapViewProps) {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);

  const osmUrl =
    'https://www.openstreetmap.org/export/embed.html?bbox=15.7%2C42.5%2C19.7%2C45.3&layer=mapnik';

  return (
    <View style={[styles.webContainer, style]}>
      <View style={styles.iframeBox}>
        <iframe
          title="Mapa Bosne i Hercegovine"
          src={osmUrl}
          style={{ width: '100%', height: '100%', border: 0 }}
        />
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>
          Prijave na mapi ({reports.length}) — za punu web mapu otvorite DaisyUI portal (port 5173)
        </Text>
      </View>

      <ScrollView style={styles.listScroll} contentContainerStyle={styles.listContent}>
        {reports.map((report) => {
          const cat = getCategory(report.kategorija);
          return (
            <TouchableOpacity
              key={report.id}
              style={styles.itemCard}
              onPress={() => onSelectReport(report.id)}
            >
              <View style={styles.itemTop}>
                <CategoryIcon categoryId={report.kategorija} size="sm" />
                <Text style={styles.itemTitle}>{cat.name}</Text>
                <StatusBadge status={report.status} />
              </View>
              <Text style={styles.itemDesc} numberOfLines={2}>
                {report.opis}
              </Text>
              <Text style={styles.itemCoords}>
                {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)} • Detalji →
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

export interface SinglePinMapViewProps {
  latitude: number;
  longitude: number;
  pinColor?: string;
  draggable?: boolean;
  onCoordinateChange?: (coords: { latitude: number; longitude: number }) => void;
  style?: ViewStyle;
}

export function SinglePinMapView({
  latitude,
  longitude,
  style,
}: SinglePinMapViewProps) {
  const delta = 0.01;
  const bbox = `${longitude - delta}%2C${latitude - delta}%2C${longitude + delta}%2C${latitude + delta}`;
  const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude}%2C${longitude}`;

  return (
    <View style={[{ width: '100%', height: '100%', overflow: 'hidden' }, style]}>
      <iframe
        title="Lokacija prijave"
        src={osmUrl}
        style={{ width: '100%', height: '100%', border: 0 }}
      />
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    webContainer: {
      flex: 1,
      paddingTop: 62,
      backgroundColor: Colors.background,
    },
    iframeBox: {
      height: 270,
      width: '100%',
      borderBottomWidth: 1,
      borderColor: Colors.border,
    },
    listHeader: {
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: Colors.card,
      borderBottomWidth: 1,
      borderColor: Colors.border,
    },
    listTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: Colors.textSecondary,
    },
    listScroll: {
      flex: 1,
    },
    listContent: {
      padding: 12,
      gap: 10,
    },
    itemCard: {
      backgroundColor: Colors.card,
      borderColor: Colors.border,
      borderWidth: 1,
      borderRadius: 20,
      padding: 14,
    },
    itemTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: 8,
    },
    itemTitle: {
      fontSize: 14,
      fontWeight: '800',
      color: Colors.text,
      flex: 1,
    },
    itemDesc: {
      fontSize: 13,
      color: Colors.text,
      marginBottom: 6,
    },
    itemCoords: {
      fontSize: 12,
      color: Colors.primary,
      fontWeight: '700',
    },
  });
