import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, type ViewStyle } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { getCategory, type Report } from '../constants/Categories';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { useTheme } from '../context/ThemeContext';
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
  const { isDark } = useTheme();
  const styles = getStyles(Colors);
  const [focusedReport, setFocusedReport] = useState<Report | null>(null);

  return (
    <View style={[styles.wrapper, style]}>
      <MapView
        style={styles.fill}
        mapType="standard"
        userInterfaceStyle={isDark ? 'dark' : 'light'}
        showsUserLocation
        showsMyLocationButton
        showsCompass
        onPress={() => setFocusedReport(null)}
        initialRegion={{
          latitude: 43.9159,
          longitude: 17.6791,
          latitudeDelta: 3.5,
          longitudeDelta: 3.5,
        }}
      >
        {reports.map((report) => {
          const cat = getCategory(report.kategorija);
          return (
            <Marker
              key={report.id}
              coordinate={{ latitude: report.latitude, longitude: report.longitude }}
              pinColor={cat.color}
              onPress={(e) => {
                e.stopPropagation();
                setFocusedReport(report);
              }}
            />
          );
        })}
      </MapView>

      {/* Bento Floating Bottom Preview Card */}
      {focusedReport && (
        <View style={styles.previewSheet}>
          <TouchableOpacity
            style={styles.previewCard}
            activeOpacity={0.9}
            onPress={() => onSelectReport(focusedReport.id)}
          >
            <View style={styles.previewHeader}>
              <CategoryIcon categoryId={focusedReport.kategorija} size="md" />
              <View style={styles.previewTitleCol}>
                <Text style={styles.previewTitle} numberOfLines={1}>
                  {getCategory(focusedReport.kategorija).name}
                </Text>
                <Text style={styles.previewMeta}>
                  {new Date(focusedReport.created_at).toLocaleDateString('bs-BA')}
                  {focusedReport.photos && focusedReport.photos.length > 0
                    ? ` • ${focusedReport.photos.length} fot.`
                    : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setFocusedReport(null)}
                hitSlop={10}
              >
                <Ionicons name="close" size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.previewDesc} numberOfLines={2}>
              {focusedReport.opis}
            </Text>

            <View style={styles.previewFooter}>
              <StatusBadge status={focusedReport.status} />
              <View style={styles.detailPill}>
                <Text style={styles.detailPillText}>Detalji</Text>
                <Ionicons name="arrow-forward" size={14} color={Colors.primaryText} />
              </View>
            </View>
          </TouchableOpacity>
        </View>
      )}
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
  pinColor,
  draggable = false,
  onCoordinateChange,
  style,
}: SinglePinMapViewProps) {
  const { isDark } = useTheme();

  return (
    <MapView
      style={[{ width: '100%', height: '100%' }, style]}
      mapType="standard"
      userInterfaceStyle={isDark ? 'dark' : 'light'}
      showsUserLocation={draggable}
      showsMyLocationButton={draggable}
      region={{
        latitude,
        longitude,
        latitudeDelta: 0.0035,
        longitudeDelta: 0.0035,
      }}
      scrollEnabled={draggable}
      zoomEnabled={draggable}
      onPress={(e) => {
        if (draggable && onCoordinateChange) {
          onCoordinateChange(e.nativeEvent.coordinate);
        }
      }}
    >
      <Marker
        coordinate={{ latitude, longitude }}
        pinColor={pinColor}
        draggable={draggable}
        onDragEnd={(e) => {
          if (onCoordinateChange) {
            onCoordinateChange(e.nativeEvent.coordinate);
          }
        }}
      />
    </MapView>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    wrapper: {
      flex: 1,
      position: 'relative',
    },
    fill: {
      width: '100%',
      height: '100%',
    },
    previewSheet: {
      position: 'absolute',
      left: 14,
      right: 14,
      bottom: 16,
    },
    previewCard: {
      backgroundColor: Colors.card,
      borderRadius: 24,
      padding: 16,
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.18,
      shadowRadius: 16,
      elevation: 8,
    },
    previewHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 8,
    },
    previewTitleCol: {
      flex: 1,
    },
    previewTitle: {
      fontSize: 16,
      fontWeight: '800',
      color: Colors.text,
    },
    previewMeta: {
      fontSize: 12,
      color: Colors.textSecondary,
      marginTop: 1,
    },
    closeBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: Colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    previewDesc: {
      fontSize: 14,
      color: Colors.text,
      lineHeight: 20,
      marginBottom: 12,
    },
    previewFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    detailPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: Colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 999,
    },
    detailPillText: {
      color: Colors.primaryText,
      fontSize: 13,
      fontWeight: '700',
    },
  });
