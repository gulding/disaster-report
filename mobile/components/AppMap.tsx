import React, { useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, type ViewStyle } from 'react-native';
import MapView, { Marker, type Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { getCategory, type Report } from '../constants/Categories';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { useTheme } from '../context/ThemeContext';
import { clusterMapReports, zoomFromLongitudeDelta } from '../lib/geo';
import CategoryIcon from './CategoryIcon';
import StatusBadge from './StatusBadge';

export interface ReportsMapViewProps {
  reports: Report[];
  onSelectReport: (id: string) => void;
  style?: ViewStyle;
}

const INITIAL_REGION: Region = {
  latitude: 43.9159,
  longitude: 17.6791,
  latitudeDelta: 3.5,
  longitudeDelta: 3.5,
};

export function ReportsMapView({
  reports,
  onSelectReport,
  style,
}: ReportsMapViewProps) {
  const Colors = useThemeColors();
  const { isDark } = useTheme();
  const styles = getStyles(Colors);
  const mapRef = useRef<MapView | null>(null);
  const [focusedReport, setFocusedReport] = useState<Report | null>(null);
  const [region, setRegion] = useState<Region>(INITIAL_REGION);

  const zoom = useMemo(() => zoomFromLongitudeDelta(region.longitudeDelta), [region.longitudeDelta]);
  const clustered = useMemo(() => clusterMapReports(reports, zoom), [reports, zoom]);

  const handleClusterPress = (lat: number, lng: number) => {
    setFocusedReport(null);
    const nextLatDelta = Math.max(0.015, region.latitudeDelta * 0.42);
    const nextLngDelta = Math.max(0.015, region.longitudeDelta * 0.42);
    mapRef.current?.animateToRegion(
      {
        latitude: lat,
        longitude: lng,
        latitudeDelta: nextLatDelta,
        longitudeDelta: nextLngDelta,
      },
      350
    );
  };

  return (
    <View style={[styles.wrapper, style]}>
      <MapView
        ref={mapRef}
        style={styles.fill}
        mapType="standard"
        userInterfaceStyle={isDark ? 'dark' : 'light'}
        showsUserLocation
        showsMyLocationButton
        showsCompass
        onPress={() => setFocusedReport(null)}
        onRegionChangeComplete={(next) => setRegion(next)}
        initialRegion={INITIAL_REGION}
      >
        {clustered.map((item) => {
          if (item.kind === 'cluster') {
            return (
              <Marker
                key={item.id}
                coordinate={{ latitude: item.latitude, longitude: item.longitude }}
                tracksViewChanges={false}
                onPress={(e) => {
                  e.stopPropagation();
                  handleClusterPress(item.latitude, item.longitude);
                }}
              >
                <View style={styles.clusterBubble}>
                  <Text style={styles.clusterText}>
                    {item.count > 99 ? '99+' : String(item.count)}
                  </Text>
                </View>
              </Marker>
            );
          }

          const report = item.report;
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
                <Text style={styles.previewMeta} numberOfLines={1}>
                  {focusedReport.adresa
                    ? focusedReport.adresa
                    : new Date(focusedReport.created_at).toLocaleDateString('bs-BA')}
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
              <View style={styles.footerLeft}>
                <StatusBadge status={focusedReport.status} />
                {(focusedReport.confirmations_count ?? 0) > 0 && (
                  <View style={styles.confirmPill}>
                    <Ionicons name="thumbs-up" size={12} color={Colors.primary} />
                    <Text style={styles.confirmText}>{focusedReport.confirmations_count}</Text>
                  </View>
                )}
              </View>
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
    clusterBubble: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: Colors.primary,
      borderWidth: 3,
      borderColor: '#FFFFFF',
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 6,
      elevation: 6,
    },
    clusterText: {
      color: Colors.primaryText,
      fontSize: 13,
      fontWeight: '900',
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
    footerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    confirmPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: Colors.primarySoft,
      paddingHorizontal: 9,
      paddingVertical: 5,
      borderRadius: 999,
    },
    confirmText: {
      fontSize: 12,
      fontWeight: '800',
      color: Colors.primary,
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
