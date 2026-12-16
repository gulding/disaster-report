import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet, Alert } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { MAX_PHOTOS } from '../lib/validation';

interface Props {
  photos: string[];
  onPhotosChange: (photos: string[]) => void;
}

export default function PhotoPicker({ photos, onPhotosChange }: Props) {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);

  const pickFromCamera = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Dozvola potrebna', 'Molimo dozvolite pristup kameri.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        onPhotosChange([...photos, result.assets[0].uri]);
      }
    } catch {
      Alert.alert('Greška', 'Nije moguće pokrenuti kameru na ovom uređaju.');
    }
  };

  const pickFromGallery = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Dozvola potrebna', 'Molimo dozvolite pristup galeriji.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.7,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        onPhotosChange([...photos, result.assets[0].uri]);
      }
    } catch {
      Alert.alert('Greška', 'Nije moguće otvoriti galeriju.');
    }
  };

  const handleAddPhoto = () => {
    if (photos.length >= MAX_PHOTOS) {
      Alert.alert('Ograničenje', `Možete dodati maksimalno ${MAX_PHOTOS} fotografije.`);
      return;
    }

    Alert.alert('Dodaj fotografiju', 'Izaberite način dodavanja fotografije', [
      { text: 'Kamera', onPress: pickFromCamera },
      { text: 'Galerija', onPress: pickFromGallery },
      { text: 'Odustani', style: 'cancel' },
    ]);
  };

  const removePhoto = (indexToRemove: number) => {
    onPhotosChange(photos.filter((_, index) => index !== indexToRemove));
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Fotografije</Text>
        <Text style={styles.count}>
          {photos.length}/{MAX_PHOTOS} (opcionalno)
        </Text>
      </View>
      <View style={styles.photoContainer}>
        {photos.map((uri, index) => (
          <View key={index} style={styles.photoWrapper}>
            <Image source={{ uri }} style={styles.photo} />
            <TouchableOpacity style={styles.deleteButton} onPress={() => removePhoto(index)}>
              <Ionicons name="close" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        ))}
        {photos.length < MAX_PHOTOS && (
          <TouchableOpacity style={styles.addButton} onPress={handleAddPhoto} activeOpacity={0.8}>
            <Ionicons name="camera-outline" size={24} color={Colors.primary} />
            <Text style={styles.addButtonText}>Dodaj</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginTop: 4,
    },
    headerRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 10,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: Colors.text,
    },
    count: {
      fontSize: 12,
      color: Colors.textSecondary,
    },
    photoContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    photoWrapper: {
      width: 88,
      height: 88,
      borderRadius: 18,
      position: 'relative',
    },
    photo: {
      width: '100%',
      height: '100%',
      borderRadius: 18,
    },
    deleteButton: {
      position: 'absolute',
      top: -6,
      right: -6,
      backgroundColor: Colors.error,
      width: 24,
      height: 24,
      borderRadius: 12,
      justifyContent: 'center',
      alignItems: 'center',
      borderWidth: 2,
      borderColor: Colors.card,
    },
    addButton: {
      width: 88,
      height: 88,
      borderRadius: 18,
      borderWidth: 1.5,
      borderColor: Colors.primary + '55',
      borderStyle: 'dashed',
      justifyContent: 'center',
      alignItems: 'center',
      gap: 4,
      backgroundColor: Colors.primarySoft,
    },
    addButtonText: {
      fontSize: 12,
      fontWeight: '700',
      color: Colors.primary,
    },
  });
