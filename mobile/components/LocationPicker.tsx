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
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchLocation = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setErrorMsg('Dozvola za lokaciju je odbijena.');
        setLoading(false);
        return;
      }

      const current = await Location.getCurrentPositionAsync({});
      onLocationChange({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      });
    } catch {
      setErrorMsg('Greška pri dohvaćanju lokacije.');
    }
    setLoading(false);
  };

  useEffect(() => {
    if (!location) {
      fetchLocation();
    }
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Lokacija problema</Text>
        <TouchableOpacity onPress={fetchLocation} disabled={loading}>
          <Text style={styles.refreshText}>Osvježi GPS</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.mapPlaceholder}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={{ marginTop: 10, color: Colors.textSecondary }}>
            Dohvaćanje GPS lokacije...
          </Text>
        </View>
      ) : location ? (
        <View style={styles.mapContainer}>
          <SinglePinMapView
            latitude={location.latitude}
            longitude={location.longitude}
            draggable
            onCoordinateChange={onLocationChange}
            style={styles.map}
          />
          <Text style={styles.coordText}>
            Lat: {location.latitude.toFixed(5)}, Lng: {location.longitude.toFixed(5)} (prevucite pin za preciznije)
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
      height: 150,
      width: '100%',
    },
    mapPlaceholder: {
      height: 150,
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
      padding: 6,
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
