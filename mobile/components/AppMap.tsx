import React from 'react';
import { View, Text, StyleSheet, type ViewStyle } from 'react-native';
import MapView, { Marker, Callout } from 'react-native-maps';
import { Categories, type Report } from '../constants/Categories';
import { useThemeColors } from '../hooks/useThemeColors';
import { useTheme } from '../context/ThemeContext';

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

  const getCategoryColor = (catId: string) => {
    const cat = Categories.find((c) => c.id === catId);
    return cat ? cat.color : Colors.primary;
  };

  const getCategoryIcon = (catId: string) => {
    const cat = Categories.find((c) => c.id === catId);
    return cat ? cat.icon : '📌';
  };

  return (
    <MapView
      style={[styles.fill, style]}
      mapType="standard"
      userInterfaceStyle={isDark ? 'dark' : 'light'}
      showsUserLocation
      showsMyLocationButton
      showsCompass
      initialRegion={{
        latitude: 43.9159,
        longitude: 17.6791,
        latitudeDelta: 3.5,
        longitudeDelta: 3.5,
      }}
    >
      {reports.map((report) => (
        <Marker
          key={report.id}
          coordinate={{ latitude: report.latitude, longitude: report.longitude }}
          pinColor={getCategoryColor(report.kategorija)}
        >
          <Callout onPress={() => onSelectReport(report.id)}>
            <View style={styles.callout}>
              <Text style={styles.calloutTitle}>
                {getCategoryIcon(report.kategorija)}{' '}
                {Categories.find((c) => c.id === report.kategorija)?.name ||
                  report.kategorija}
              </Text>
              <Text style={styles.calloutDesc} numberOfLines={2}>
                {report.opis}
              </Text>
              <Text style={styles.calloutLink}>Detalji &gt;</Text>
            </View>
          </Callout>
        </Marker>
      ))}
    </MapView>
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
      style={[styles.fill, style]}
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

const styles = StyleSheet.create({
  fill: {
    width: '100%',
    height: '100%',
  },
  callout: {
    width: 210,
    padding: 6,
    backgroundColor: '#FFFFFF',
  },
  calloutTitle: {
    fontWeight: 'bold',
    fontSize: 14,
    color: '#111827',
    marginBottom: 4,
  },
  calloutDesc: {
    fontSize: 12,
    color: '#4B5563',
    marginBottom: 8,
  },
  calloutLink: {
    color: '#047857',
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'right',
  },
});
