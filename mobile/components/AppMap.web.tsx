import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  type ViewStyle,
} from 'react-native';
import { Categories, type Report } from '../constants/Categories';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';

export interface ReportsMapViewProps {
  reports: Report[];
  onSelectReport: (id: string) => void;
  style?: ViewStyle;
}

/**
 * Web fallback for `react-native-maps` (which uses native Fabric components unsupported on web).
 * Renders an OpenStreetMap overview of BiH plus clickable report markers list.
 */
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
          const cat = Categories.find((c) => c.id === report.kategorija);
          return (
            <TouchableOpacity
              key={report.id}
              style={styles.itemCard}
              onPress={() => onSelectReport(report.id)}
            >
              <Text style={[styles.itemTitle, { color: cat?.color || Colors.primary }]}>
                {cat?.icon || '📌'} {cat?.name || report.kategorija}
              </Text>
              <Text style={styles.itemDesc} numberOfLines={2}>
                {report.opis}
              </Text>
              <Text style={styles.itemCoords}>
                {report.latitude.toFixed(4)}, {report.longitude.toFixed(4)} • Detalji &gt;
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
      paddingTop: 58,
      backgroundColor: Colors.background,
    },
    iframeBox: {
      height: 280,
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
      borderRadius: 10,
      padding: 12,
    },
    itemTitle: {
      fontSize: 14,
      fontWeight: 'bold',
      marginBottom: 4,
    },
    itemDesc: {
      fontSize: 13,
      color: Colors.text,
      marginBottom: 6,
    },
    itemCoords: {
      fontSize: 12,
      color: Colors.primary,
      fontWeight: '600',
    },
  });
