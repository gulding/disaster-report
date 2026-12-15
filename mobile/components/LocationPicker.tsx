import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import * as Location from 'expo-location';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { SinglePinMapView } from './AppMap';

interface LocationCoords {
  latitude: number;
  longitude: number;
}

interface Props {
  location: LocationCoords | null;
  onLocationChange: (loc: LocationCoords) => void;
}

export default function LocationPicker({ location, onLocationChange }: Props) {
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

      // 1. Show last known fix immediately so the map opens fast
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

      // 2. Refine with high-accuracy GPS fix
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
        <Text style={styles.title}>Lokacija problema</Text>
        <TouchableOpacity onPress={fetchLocation} disabled={loading || refining}>
          <Text style={styles.refreshText}>
            {refining ? 'Preciziranje GPS...' : 'Osvježi GPS'}
          </Text>
        </TouchableOpacity>
      </View>

      {loading && !location ? (
        <View style={styles.mapPlaceholder}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={{ marginTop: 10, color: Colors.textSecondary }}>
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
          <Text style={styles.coordText}>
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
            {accuracyMeters !== null ? ` (±${accuracyMeters} m)` : ' (ručno označeno)'}
            {' • '}Dodirnite mapu ili prevucite pin
          </Text>
        </View>
      ) : (
        <View style={styles.mapPlaceholder}>
          <Text style={{ color: Colors.error, marginBottom: 10 }}>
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
      marginVertical: 10,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    title: {
      fontSize: 16,
      fontWeight: 'bold',
      color: Colors.text,
    },
    refreshText: {
      fontSize: 13,
      fontWeight: '600',
      color: Colors.primary,
    },
    mapContainer: {
      borderRadius: 12,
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
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
    },
    coordText: {
      fontSize: 12,
      color: Colors.textSecondary,
      textAlign: 'center',
      padding: 8,
      backgroundColor: Colors.card,
    },
    button: {
      backgroundColor: Colors.primary,
      padding: 10,
      borderRadius: 8,
    },
    buttonText: {
      color: 'white',
      fontWeight: 'bold',
    },
  });
