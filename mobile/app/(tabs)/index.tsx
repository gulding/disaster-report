import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import { useAuth } from '../../context/AuthContext';
import CategoryPicker from '../../components/CategoryPicker';
import LocationPicker from '../../components/LocationPicker';
import PhotoPicker from '../../components/PhotoPicker';
import {
  Priorities,
  type ReportCategoryId,
  type ReportPriorityId,
} from '../../constants/Categories';
import { router } from 'expo-router';
import {
  MAX_DESCRIPTION_LENGTH,
  validateReportInput,
} from '../../lib/validation';
import { submitReport } from '../../lib/reportsApi';

export default function HomeScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { user, session, authReady, refreshSession } = useAuth();

  const [category, setCategory] = useState<ReportCategoryId | null>(null);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<ReportPriorityId>('srednji');
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    const validationError = validateReportInput({
      category,
      description,
      priority,
      location,
      photoCount: photos.length,
    });
    if (validationError) {
      Alert.alert('Greška', validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      const activeUser = user ?? (await refreshSession());
      if (!activeUser) {
        throw new Error(
          'Nije moguće uspostaviti sesiju. Provjerite internet konekciju i pokušajte ponovo.'
        );
      }

      const result = await submitReport({
        user: activeUser,
        session,
        category: category!,
        description,
        priority,
        location: location!,
        photos,
      });

      const successMessage =
        result.moderationStatus === 'pending'
          ? 'Vaša prijava je poslana i čeka brzo odobrenje moderatora prije objave na javnoj mapi.'
          : 'Vaša prijava je uspješno poslana!';

      Alert.alert('Uspješno', successMessage, [
        {
          text: 'U redu',
          onPress: () => {
            setCategory(null);
            setDescription('');
            setPriority('srednji');
            setPhotos([]);
            router.push('/reports');
          },
        },
      ]);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'Došlo je do greške prilikom slanja prijave.';
      Alert.alert('Greška', message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
      <CategoryPicker
        selectedId={category}
        onSelect={(id) => setCategory(id as ReportCategoryId)}
      />

      {category && (
        <View style={styles.formContainer}>
          <LocationPicker location={location} onLocationChange={setLocation} />

          <Text style={styles.label}>Opis problema</Text>
          <TextInput
            style={styles.textInput}
            multiline
            numberOfLines={4}
            maxLength={MAX_DESCRIPTION_LENGTH}
            placeholder="Opišite šta se dešava (nemojte unositi lične podatke)..."
            placeholderTextColor={Colors.textSecondary}
            value={description}
            onChangeText={setDescription}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>
            {description.trim().length}/{MAX_DESCRIPTION_LENGTH}
          </Text>

          <Text style={styles.label}>Prioritet</Text>
          <View style={styles.priorityContainer}>
            {Priorities.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={[
                  styles.priorityChip,
                  priority === p.id && styles.priorityChipSelected,
                ]}
                onPress={() => setPriority(p.id)}
              >
                <Text
                  style={[
                    styles.priorityText,
                    priority === p.id && styles.priorityTextSelected,
                  ]}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <PhotoPicker photos={photos} onPhotosChange={setPhotos} />

          <TouchableOpacity
            style={[
              styles.submitButton,
              (isSubmitting || !authReady) && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={isSubmitting || !authReady}
          >
            {isSubmitting || !authReady ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.submitButtonText}>Pošalji Prijavu</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
    },
    contentContainer: {
      padding: 16,
      paddingBottom: 40,
    },
    formContainer: {
      marginTop: 10,
    },
    label: {
      fontSize: 16,
      fontWeight: 'bold',
      color: Colors.text,
      marginBottom: 8,
      marginTop: 16,
    },
    textInput: {
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: 8,
      padding: 12,
      fontSize: 16,
      minHeight: 100,
      color: Colors.text,
    },
    charCount: {
      fontSize: 12,
      color: Colors.textSecondary,
      textAlign: 'right',
      marginTop: 4,
    },
    priorityContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 10,
    },
    priorityChip: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 20,
      backgroundColor: Colors.surfaceAlt,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    priorityChipSelected: {
      backgroundColor: Colors.primary + '20',
      borderColor: Colors.primary,
    },
    priorityText: {
      color: Colors.textSecondary,
      fontWeight: 'bold',
    },
    priorityTextSelected: {
      color: Colors.primary,
    },
    submitButton: {
      backgroundColor: Colors.primary,
      padding: 16,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 30,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 4,
      elevation: 3,
    },
    submitButtonDisabled: {
      opacity: 0.7,
    },
    submitButtonText: {
      color: 'white',
      fontSize: 18,
      fontWeight: 'bold',
    },
  });
