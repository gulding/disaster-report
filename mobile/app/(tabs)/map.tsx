import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Text,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import MapView, { Marker, Callout, UrlTile } from 'react-native-maps';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import {
  Categories,
  type Report,
  type ReportCategoryId,
} from '../../constants/Categories';
import { router, useFocusEffect } from 'expo-router';
import { fetchPublicReports } from '../../lib/reportsApi';

export default function MapScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const [reports, setReports] = useState<Report[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<ReportCategoryId | 'all'>('all');
  const [loading, setLoading] = useState(true);

  const loadReports = useCallback(async () => {
    try {
      setLoading(true);
      const data = await fetchPublicReports();
      setReports(data);
    } catch (error) {
      console.error('Error fetching reports:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadReports();
    }, [loadReports])
  );

  const filteredReports = useMemo(
    () =>
      selectedCategory === 'all'
        ? reports
        : reports.filter((r) => r.kategorija === selectedCategory),
    [reports, selectedCategory]
  );

  const getCategoryColor = (catId: string) => {
    const cat = Categories.find((c) => c.id === catId);
    return cat ? cat.color : Colors.primary;
  };

  const getCategoryIcon = (catId: string) => {
    const cat = Categories.find((c) => c.id === catId);
    return cat ? cat.icon : '📌';
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterContent}
      >
        <TouchableOpacity
          style={[
            styles.filterChip,
            selectedCategory === 'all' && styles.filterChipActive,
          ]}
          onPress={() => setSelectedCategory('all')}
        >
          <Text
            style={[
              styles.filterText,
              selectedCategory === 'all' && styles.filterTextActive,
            ]}
          >
            Sve ({reports.length})
          </Text>
        </TouchableOpacity>
        {Categories.map((cat) => (
          <TouchableOpacity
            key={cat.id}
            style={[
              styles.filterChip,
              selectedCategory === cat.id && styles.filterChipActive,
            ]}
            onPress={() => setSelectedCategory(cat.id)}
          >
            <Text
              style={[
                styles.filterText,
                selectedCategory === cat.id && styles.filterTextActive,
              ]}
            >
              {cat.icon} {cat.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      )}

      <MapView
        style={styles.map}
        initialRegion={{
          latitude: 43.9159,
          longitude: 17.6791,
          latitudeDelta: 3.5,
          longitudeDelta: 3.5,
        }}
      >
        <UrlTile
          urlTemplate="https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
          maximumZ={19}
          flipY={false}
        />
        {filteredReports.map((report) => (
          <Marker
            key={report.id}
            coordinate={{ latitude: report.latitude, longitude: report.longitude }}
            pinColor={getCategoryColor(report.kategorija)}
          >
            <Callout onPress={() => router.push(`/report/${report.id}`)}>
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
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    filterBar: {
      position: 'absolute',
      top: 10,
      left: 0,
      right: 0,
      zIndex: 2,
      maxHeight: 44,
    },
    filterContent: {
      paddingHorizontal: 12,
      gap: 8,
      alignItems: 'center',
    },
    filterChip: {
      backgroundColor: Colors.card,
      borderColor: Colors.border,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      elevation: 3,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.15,
      shadowRadius: 2,
    },
    filterChipActive: {
      backgroundColor: Colors.primary,
      borderColor: Colors.primary,
    },
    filterText: {
      color: Colors.text,
      fontSize: 12,
      fontWeight: '600',
    },
    filterTextActive: {
      color: '#FFFFFF',
    },
    map: {
      width: '100%',
      height: '100%',
    },
    loadingContainer: {
      position: 'absolute',
      top: 64,
      left: '50%',
      marginLeft: -24,
      zIndex: 1,
      backgroundColor: Colors.card,
      padding: 10,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 4,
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
