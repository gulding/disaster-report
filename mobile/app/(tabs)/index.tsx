import React, { useState, useCallback, useEffect, useMemo } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../../hooks/useThemeColors';
import { useAuth } from '../../context/AuthContext';
import { useOfflineQueue } from '../../context/OfflineQueueContext';
import CategoryPicker from '../../components/CategoryPicker';
import LocationPicker from '../../components/LocationPicker';
import PhotoPicker from '../../components/PhotoPicker';
import {
  Priorities,
  type Report,
  type ReportCategoryId,
  type ReportPriorityId,
} from '../../constants/Categories';
import { router, useFocusEffect } from 'expo-router';
import {
  MAX_DESCRIPTION_LENGTH,
  validateReportInput,
} from '../../lib/validation';
import {
  fetchPublicReports,
  submitReport,
  toggleReportConfirmation,
} from '../../lib/reportsApi';
import { findNearbyDuplicates, reverseGeocodeBiH } from '../../lib/geo';
import { isLikelyNetworkError } from '../../lib/offlineQueue';

export default function HomeScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { user, session, isAnonymous, authReady, refreshSession } = useAuth();
  const { drafts, syncing, queueDraft, syncDrafts } = useOfflineQueue();

  const [category, setCategory] = useState<ReportCategoryId | null>(null);
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<ReportPriorityId>('srednji');
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [adresa, setAdresa] = useState<string | null>(null);
  const [opcina, setOpcina] = useState<string | null>(null);
  const [geocoding, setGeocoding] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [publicReports, setPublicReports] = useState<Report[]>([]);
  const [confirmedDupId, setConfirmedDupId] = useState<string | null>(null);
  const [communityStats, setCommunityStats] = useState<{ total: number; resolved: number }>({
    total: 0,
    resolved: 0,
  });

  useFocusEffect(
    useCallback(() => {
      let mounted = true;
      fetchPublicReports()
        .then((list) => {
          if (!mounted) return;
          setPublicReports(list);
          setCommunityStats({
            total: list.length,
            resolved: list.filter((r) => r.status === 'rijeseno').length,
          });
        })
        .catch(() => {});
      return () => {
        mounted = false;
      };
    }, [])
  );

  // Reverse-geocode selected location into readable BiH street & municipality
  useEffect(() => {
    if (!location) {
      setAdresa(null);
      setOpcina(null);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      setGeocoding(true);
      reverseGeocodeBiH(location.latitude, location.longitude)
        .then((geo) => {
          if (!active) return;
          setAdresa(geo?.adresa ?? null);
          setOpcina(geo?.opcina ?? null);
        })
        .finally(() => {
          if (active) setGeocoding(false);
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [location]);

  const nearbyDuplicates = useMemo(() => {
    if (!category || !location) return [];
    return findNearbyDuplicates(publicReports, category, location, 150);
  }, [publicReports, category, location]);

  const handleConfirmDuplicate = async (report: Report) => {
    try {
      const activeUser = user ?? (await refreshSession());
      if (!activeUser) {
        Alert.alert('Greška', 'Nije moguće uspostaviti sesiju.');
        return;
      }
      await toggleReportConfirmation(report.id, activeUser.id, false);
      setConfirmedDupId(report.id);
      Alert.alert(
        'Hvala!',
        'Vaša potvrda je dodana postojećoj prijavi umjesto slanja duplikata.'
      );
    } catch (err) {
      Alert.alert('Obavijest', err instanceof Error ? err.message : 'Potvrda nije uspjela.');
    }
  };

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
        adresa,
        opcina,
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
            setConfirmedDupId(null);
            router.push('/reports');
          },
        },
      ]);
    } catch (error: unknown) {
      if (isLikelyNetworkError(error)) {
        await queueDraft({
          category: category!,
          description,
          priority,
          location: location!,
          adresa,
          opcina,
          photos,
        });
        Alert.alert(
          'Sačuvano offline',
          'Trenutno nema internet veze. Prijava je sigurno sačuvana na uređaju i bit će automatski poslana čim se konekcija vrati.',
          [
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
          ]
        );
        return;
      }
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
      {/* Offline Queued Drafts Banner */}
      {drafts.length > 0 && (
        <View style={styles.offlineBanner}>
          <View style={styles.offlineIcon}>
            <Ionicons name="cloud-offline-outline" size={18} color={Colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.offlineTitle}>
              {drafts.length} {drafts.length === 1 ? 'prijava čeka' : 'prijava čekaju'} internet vezu
            </Text>
            <Text style={styles.offlineSub}>Automatski će se poslati kad budete online.</Text>
          </View>
          <TouchableOpacity
            style={styles.offlineBtn}
            onPress={() => void syncDrafts()}
            disabled={syncing}
          >
            <Text style={styles.offlineBtnText}>{syncing ? '...' : 'Pošalji'}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Bento Civic Soft Community Impact Header */}
      <View style={styles.bentoRow}>
        <TouchableOpacity
          style={styles.bentoPrimary}
          activeOpacity={0.88}
          onPress={() => router.push('/map')}
        >
          <View style={styles.bentoTopRow}>
            <Text style={styles.bentoPrimaryKicker}>BiH zajednica</Text>
            <Ionicons name="arrow-up-outline" size={16} color={Colors.primaryText} style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
          <Text style={styles.bentoPrimaryNumber}>{communityStats.total}</Text>
          <Text style={styles.bentoPrimarySub}>
            aktivnih • {communityStats.resolved} riješeno
          </Text>
        </TouchableOpacity>

        <View style={styles.bentoSecondary}>
          <View style={styles.shieldBadge}>
            <Ionicons name="shield-checkmark" size={18} color={Colors.primary} />
          </View>
          <Text style={styles.bentoSecTitle}>
            {isAnonymous ? 'Anonimno' : 'Verifikovano'}
          </Text>
          <Text style={styles.bentoSecSub}>
            JMBG &amp; spam zaštita aktivna
          </Text>
        </View>
      </View>

      <CategoryPicker
        selectedId={category}
        onSelect={(id) => setCategory(id as ReportCategoryId)}
      />

      {category && (
        <View style={styles.formStack}>
          {/* Bento Card: Location */}
          <View style={styles.bentoCard}>
            <LocationPicker
              location={location}
              onLocationChange={setLocation}
              addressLabel={adresa}
              geocoding={geocoding}
            />

            {nearbyDuplicates.length > 0 && (
              <View style={styles.dupCard}>
                <View style={styles.dupHeader}>
                  <Ionicons name="warning" size={16} color={Colors.accent} />
                  <Text style={styles.dupTitle}>
                    Sličan problem već je prijavljen ({nearbyDuplicates[0].distanceMeters} m)
                  </Text>
                </View>
                <Text style={styles.dupDesc} numberOfLines={2}>
                  {nearbyDuplicates[0].report.opis}
                </Text>
                <View style={styles.dupActions}>
                  <TouchableOpacity
                    style={styles.dupConfirmBtn}
                    disabled={confirmedDupId === nearbyDuplicates[0].report.id}
                    onPress={() => void handleConfirmDuplicate(nearbyDuplicates[0].report)}
                  >
                    <Ionicons name="thumbs-up" size={13} color="#FFFFFF" />
                    <Text style={styles.dupConfirmText}>
                      {confirmedDupId === nearbyDuplicates[0].report.id
                        ? 'Potvrđeno (+1)'
                        : 'Potvrdi postojeću (+1)'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.dupViewBtn}
                    onPress={() => router.push(`/report/${nearbyDuplicates[0].report.id}`)}
                  >
                    <Text style={styles.dupViewText}>Pogledaj</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Bento Card: Description & Priority */}
          <View style={styles.bentoCard}>
            <Text style={styles.sectionLabel}>Opis problema</Text>
            <TextInput
              style={styles.textInput}
              multiline
              numberOfLines={4}
              maxLength={MAX_DESCRIPTION_LENGTH}
              placeholder="Opišite šta se dešava i tačnu ulicu (bez JMBG-a ili broja telefona)..."
              placeholderTextColor={Colors.textSecondary}
              value={description}
              onChangeText={setDescription}
              textAlignVertical="top"
            />
            <Text style={styles.charCount}>
              {description.trim().length}/{MAX_DESCRIPTION_LENGTH}
            </Text>

            <Text style={[styles.sectionLabel, { marginTop: 14 }]}>Prioritet</Text>
            <View style={styles.priorityContainer}>
              {Priorities.map((p) => {
                const selected = priority === p.id;
                return (
                  <TouchableOpacity
                    key={p.id}
                    activeOpacity={0.82}
                    style={[
                      styles.priorityChip,
                      selected && {
                        backgroundColor: p.color + '20',
                        borderColor: p.color,
                      },
                    ]}
                    onPress={() => setPriority(p.id)}
                  >
                    <View
                      style={[
                        styles.priorityDot,
                        { backgroundColor: selected ? p.color : Colors.textSecondary },
                      ]}
                    />
                    <Text
                      style={[
                        styles.priorityText,
                        selected && { color: p.color },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Bento Card: Photos */}
          <View style={styles.bentoCard}>
            <PhotoPicker photos={photos} onPhotosChange={setPhotos} />
          </View>

          <TouchableOpacity
            style={[
              styles.submitButton,
              (isSubmitting || !authReady) && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={isSubmitting || !authReady}
            activeOpacity={0.85}
          >
            {isSubmitting || !authReady ? (
              <ActivityIndicator color={Colors.primaryText} />
            ) : (
              <View style={styles.submitInner}>
                <Ionicons name="send" size={18} color={Colors.primaryText} />
                <Text style={styles.submitButtonText}>Pošalji prijavu</Text>
              </View>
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
      paddingBottom: 36,
      gap: 14,
    },
    bentoRow: {
      flexDirection: 'row',
      gap: 12,
    },
    bentoPrimary: {
      flex: 1.15,
      backgroundColor: Colors.primary,
      borderRadius: 24,
      padding: 16,
      justifyContent: 'space-between',
      shadowColor: Colors.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 12,
      elevation: 4,
    },
    bentoTopRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    bentoPrimaryKicker: {
      color: Colors.primaryText,
      opacity: 0.85,
      fontSize: 12,
      fontWeight: '700',
    },
    bentoPrimaryNumber: {
      color: Colors.primaryText,
      fontSize: 32,
      fontWeight: '900',
      marginTop: 4,
      letterSpacing: -0.5,
    },
    bentoPrimarySub: {
      color: Colors.primaryText,
      opacity: 0.9,
      fontSize: 12,
      fontWeight: '600',
      marginTop: 2,
    },
    bentoSecondary: {
      flex: 1,
      backgroundColor: Colors.card,
      borderRadius: 24,
      padding: 16,
      borderWidth: 1,
      borderColor: Colors.border,
      justifyContent: 'space-between',
    },
    shieldBadge: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: Colors.primarySoft,
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: 8,
    },
    bentoSecTitle: {
      fontSize: 15,
      fontWeight: '800',
      color: Colors.text,
    },
    bentoSecSub: {
      fontSize: 12,
      color: Colors.textSecondary,
      marginTop: 2,
      lineHeight: 16,
    },
    formStack: {
      gap: 14,
    },
    bentoCard: {
      backgroundColor: Colors.card,
      borderRadius: 24,
      padding: 16,
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#0B1F18',
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 2,
    },
    sectionLabel: {
      fontSize: 15,
      fontWeight: '700',
      color: Colors.text,
      marginBottom: 8,
    },
    textInput: {
      backgroundColor: Colors.background,
      borderWidth: 1,
      borderColor: Colors.border,
      borderRadius: 16,
      padding: 14,
      fontSize: 15,
      minHeight: 108,
      color: Colors.text,
    },
    charCount: {
      fontSize: 12,
      color: Colors.textSecondary,
      textAlign: 'right',
      marginTop: 6,
    },
    priorityContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    priorityChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 999,
      backgroundColor: Colors.background,
      borderWidth: 1.5,
      borderColor: Colors.border,
    },
    priorityDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    priorityText: {
      color: Colors.textSecondary,
      fontWeight: '700',
      fontSize: 13,
    },
    submitButton: {
      backgroundColor: Colors.primary,
      paddingVertical: 17,
      borderRadius: 20,
      alignItems: 'center',
      marginTop: 4,
      shadowColor: Colors.primary,
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.28,
      shadowRadius: 12,
      elevation: 4,
    },
    submitButtonDisabled: {
      opacity: 0.7,
    },
    submitInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    submitButtonText: {
      color: Colors.primaryText,
      fontSize: 17,
      fontWeight: '800',
    },
    offlineBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.accent + '55',
      borderRadius: 20,
      padding: 12,
    },
    offlineIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: Colors.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    offlineTitle: {
      fontSize: 13,
      fontWeight: '800',
      color: Colors.text,
    },
    offlineSub: {
      fontSize: 11.5,
      color: Colors.textSecondary,
      marginTop: 1,
    },
    offlineBtn: {
      backgroundColor: Colors.accent,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
    },
    offlineBtnText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    dupCard: {
      marginTop: 12,
      backgroundColor: Colors.accentSoft,
      borderWidth: 1,
      borderColor: Colors.accent + '55',
      borderRadius: 18,
      padding: 12,
      gap: 8,
    },
    dupHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    dupTitle: {
      flex: 1,
      fontSize: 12.5,
      fontWeight: '800',
      color: Colors.accent,
    },
    dupDesc: {
      fontSize: 12.5,
      color: Colors.text,
      lineHeight: 17,
    },
    dupActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    dupConfirmBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: Colors.accent,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
    },
    dupConfirmText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
    },
    dupViewBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 999,
      backgroundColor: Colors.card,
      borderWidth: 1,
      borderColor: Colors.border,
    },
    dupViewText: {
      color: Colors.text,
      fontSize: 12,
      fontWeight: '700',
    },
  });
