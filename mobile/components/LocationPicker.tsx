import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { SinglePinMapView } from './AppMap';

interface LocationCoords {
  latitude: number;
  longitude: number;
}

interface Props {
  location: LocationCoords | null;
  onLocationChange: (loc: LocationCoords) => void;
  addressLabel?: string | null;
  geocoding?: boolean;
}

export default function LocationPicker({
  location,
  onLocationChange,
  addressLabel,
  geocoding = false,
}: Props) {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const [loading, setLoading] = useState(false);
  const [refining, setRefining] = useState(false);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchLocation = async () => {
    setErrorMsg(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('Dozvola za lokaciju je odbijena.');
        setLoading(false);
        return;
      }

      if (!location) {
        setLoading(true);
        const lastKnown = await Location.getLastKnownPositionAsync({
          maxAge: 60000,
          requiredAccuracy: 150,
        });
        if (lastKnown) {
          onLocationChange({
            latitude: lastKnown.coords.latitude,
            longitude: lastKnown.coords.longitude,
          });
          setAccuracyMeters(
            typeof lastKnown.coords.accuracy === 'number'
              ? Math.round(lastKnown.coords.accuracy)
              : null
          );
          setLoading(false);
        }
      }

      setRefining(true);
      let precise: Location.LocationObject;
      try {
        precise = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Highest,
        });
      } catch {
        precise = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
      }

      onLocationChange({
        latitude: precise.coords.latitude,
        longitude: precise.coords.longitude,
      });
      setAccuracyMeters(
        typeof precise.coords.accuracy === 'number'
          ? Math.round(precise.coords.accuracy)
          : null
      );
    } catch {
      if (!location) {
        setErrorMsg('Greška pri dohvaćanju GPS lokacije.');
      }
    } finally {
      setLoading(false);
      setRefining(false);
    }
  };

  useEffect(() => {
    if (!location) {
      fetchLocation();
    }
  }, []);

  const handleManualPick = (coords: LocationCoords) => {
    setAccuracyMeters(null);
    onLocationChange(coords);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons name="location" size={18} color={Colors.primary} />
          <Text style={styles.title}>Lokacija problema</Text>
        </View>
        <TouchableOpacity
          style={styles.refreshPill}
          onPress={fetchLocation}
          disabled={loading || refining}
        >
          <Ionicons name="locate" size={14} color={Colors.primary} />
          <Text style={styles.refreshText}>
            {refining ? 'Preciziranje...' : 'Osvježi GPS'}
          </Text>
        </TouchableOpacity>
      </View>

      {loading && !location ? (
        <View style={styles.mapPlaceholder}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={{ marginTop: 10, color: Colors.textSecondary, fontSize: 13 }}>
            Dohvaćanje tačne GPS lokacije...
          </Text>
        </View>
      ) : location ? (
        <View style={styles.mapContainer}>
          <SinglePinMapView
            latitude={location.latitude}
            longitude={location.longitude}
            draggable
            onCoordinateChange={handleManualPick}
            style={styles.map}
          />
          <View style={styles.coordBar}>
            {geocoding ? (
              <Text style={styles.addressText}>Prepoznajem adresu...</Text>
            ) : addressLabel ? (
              <Text style={styles.addressText} numberOfLines={1}>
                {addressLabel}
              </Text>
            ) : null}
            <View style={styles.coordSubRow}>
              <Text style={styles.coordText}>
                {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
                {accuracyMeters !== null ? ` (±${accuracyMeters} m)` : ' • ručno'}
              </Text>
              <Text style={styles.hintText}>Dodirnite mapu ili prevucite pin</Text>
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.mapPlaceholder}>
          <Text style={{ color: Colors.error, marginBottom: 10, fontSize: 13 }}>
            {errorMsg || 'Lokacija nije dostupna'}
          </Text>
          <TouchableOpacity style={styles.button} onPress={fetchLocation}>
            <Text style={styles.buttonText}>Pokušaj ponovo</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginBottom: 4,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: Colors.text,
    },
    refreshPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: Colors.primarySoft,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    refreshText: {
      fontSize: 12,
      fontWeight: '700',
      color: Colors.primary,
    },
    mapContainer: {
      borderRadius: 18,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: Colors.border,
    },
    map: {
      height: 220,
      width: '100%',
    },
    mapPlaceholder: {
      height: 220,
      width: '100%',
      backgroundColor: Colors.surfaceAlt,
      borderRadius: 18,
      justifyContent: 'center',
      alignItems: 'center',
    },
    coordBar: {
      backgroundColor: Colors.surfaceAlt,
      paddingHorizontal: 12,
      paddingVertical: 8,
      gap: 3,
    },
    addressText: {
      fontSize: 13,
      fontWeight: '800',
      color: Colors.primary,
    },
    coordSubRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 4,
    },
    coordText: {
      fontSize: 12,
      fontWeight: '700',
      color: Colors.text,
    },
    hintText: {
      fontSize: 11,
      color: Colors.textSecondary,
    },
    button: {
      backgroundColor: Colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 14,
    },
    buttonText: {
      color: Colors.primaryText,
      fontWeight: 'bold',
    },
  });
