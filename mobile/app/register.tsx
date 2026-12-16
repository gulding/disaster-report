import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useThemeColors, type ThemeColors } from '../hooks/useThemeColors';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { validateCredentials } from '../lib/validation';
import { router } from 'expo-router';

export default function RegisterScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { user } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    const validationError = validateCredentials(email, password, true);
    if (validationError) {
      Alert.alert('Greška', validationError);
      return;
    }

    setLoading(true);
    try {
      const trimmedEmail = email.trim();
      const upgradingAnon = Boolean(user?.is_anonymous);

      const { error } = upgradingAnon
        ? await supabase.auth.updateUser({ email: trimmedEmail, password })
        : await supabase.auth.signUp({ email: trimmedEmail, password });

      if (error) {
        Alert.alert('Greška', error.message);
        return;
      }

      if (upgradingAnon) {
        Alert.alert(
          'Uspješno',
          'Račun je aktiviran! Sve vaše dosadašnje anonimne prijave su automatski sačuvane.',
          [{ text: 'U redu', onPress: () => router.replace('/(tabs)/profile') }]
        );
      } else {
        Alert.alert('Uspješno', 'Registracija uspješna!', [
          { text: 'U redu', onPress: () => router.replace('/(tabs)/profile') },
        ]);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name="person-add-outline" size={28} color={Colors.primary} />
        </View>
        <Text style={styles.title}>Kreirajte račun</Text>
        <Text style={styles.subtitle}>
          Vaše dosadašnje prijave sa ovog uređaja ostaju sačuvane.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Email adresa"
          placeholderTextColor={Colors.textSecondary}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />

        <TextInput
          style={styles.input}
          placeholder="Lozinka (min. 8 znakova)"
          placeholderTextColor={Colors.textSecondary}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleRegister}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={Colors.primaryText} />
          ) : (
            <Text style={styles.buttonText}>Registruj se</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.linkButton} onPress={() => router.replace('/login')}>
          <Text style={styles.linkText}>Već imate račun? Prijavite se</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const getStyles = (Colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: Colors.background,
      padding: 20,
      justifyContent: 'center',
    },
    card: {
      backgroundColor: Colors.card,
      borderRadius: 26,
      padding: 24,
      borderWidth: 1,
      borderColor: Colors.border,
      shadowColor: '#0B1F18',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 14,
      elevation: 3,
    },
    iconCircle: {
      width: 56,
      height: 56,
      borderRadius: 18,
      backgroundColor: Colors.primarySoft,
      justifyContent: 'center',
      alignItems: 'center',
      alignSelf: 'center',
      marginBottom: 14,
    },
    title: {
      fontSize: 24,
      fontWeight: '800',
      color: Colors.text,
      textAlign: 'center',
    },
    subtitle: {
      fontSize: 13,
      color: Colors.textSecondary,
      textAlign: 'center',
      marginTop: 6,
      marginBottom: 24,
    },
    input: {
      backgroundColor: Colors.background,
      color: Colors.text,
      borderWidth: 1,
      borderColor: Colors.border,
      padding: 15,
      borderRadius: 16,
      marginBottom: 14,
      fontSize: 15,
    },
    button: {
      backgroundColor: Colors.primary,
      padding: 16,
      borderRadius: 16,
      alignItems: 'center',
      marginTop: 6,
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    buttonText: {
      color: Colors.primaryText,
      fontSize: 16,
      fontWeight: '800',
    },
    linkButton: {
      marginTop: 18,
      alignItems: 'center',
    },
    linkText: {
      color: Colors.primary,
      fontSize: 14,
      fontWeight: '700',
    },
  });
