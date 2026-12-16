import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  StyleSheet,
  ActivityIndicator,
  Text,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import {
  Categories,
  type Report,
  type ReportCategoryId,
} from '../../constants/Categories';
import { router, useFocusEffect } from 'expo-router';
import { fetchPublicReports } from '../../lib/reportsApi';
import { ReportsMapView } from '../../components/AppMap';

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
          activeOpacity={0.85}
        >
          <Ionicons
            name="layers-outline"
            size={14}
            color={selectedCategory === 'all' ? Colors.primaryText : Colors.primary}
          />
          <Text
            style={[
              styles.filterText,
              selectedCategory === 'all' && styles.filterTextActive,
            ]}
          >
            Sve ({reports.length})
          </Text>
        </TouchableOpacity>

        {Categories.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.filterChip,
                active && styles.filterChipActive,
              ]}
              onPress={() => setSelectedCategory(cat.id)}
              activeOpacity={0.85}
            >
              <Ionicons
                name={cat.ionicon}
                size={14}
                color={active ? Colors.primaryText : cat.color}
              />
              <Text
                style={[
                  styles.filterText,
                  active && styles.filterTextActive,
                ]}
              >
                {cat.shortName}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {loading && (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="small" color={Colors.primary} />
        </View>
      )}

      <ReportsMapView
        reports={filteredReports}
        onSelectReport={(id) => router.push(`/report/${id}`)}
        style={styles.map}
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
    filterBar: {
      position: 'absolute',
      top: 12,
      left: 0,
      right: 0,
      zIndex: 2,
      maxHeight: 46,
    },
    filterContent: {
      paddingHorizontal: 14,
      gap: 8,
      alignItems: 'center',
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: Colors.card,
      borderColor: Colors.border,
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      elevation: 4,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 4,
    },
    filterChipActive: {
      backgroundColor: Colors.primary,
      borderColor: Colors.primary,
    },
    filterText: {
      color: Colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
    filterTextActive: {
      color: Colors.primaryText,
    },
    map: {
      width: '100%',
      height: '100%',
    },
    loadingContainer: {
      position: 'absolute',
      top: 66,
      left: '50%',
      marginLeft: -20,
      zIndex: 1,
      backgroundColor: Colors.card,
      padding: 10,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.16,
      shadowRadius: 4,
      elevation: 4,
    },
  });
