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
      <Text style={styles.title}>Registracija</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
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
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>Registruj se</Text>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.linkButton} onPress={() => router.replace('/login')}>
        <Text style={styles.linkText}>Već imate račun? Prijavite se</Text>
      </TouchableOpacity>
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
    title: {
      fontSize: 28,
      fontWeight: 'bold',
      color: Colors.text,
      marginBottom: 30,
      textAlign: 'center',
    },
    input: {
      backgroundColor: Colors.card,
      color: Colors.text,
      borderWidth: 1,
      borderColor: Colors.border,
      padding: 16,
      borderRadius: 8,
      marginBottom: 16,
      fontSize: 16,
    },
    button: {
      backgroundColor: Colors.primary,
      padding: 16,
      borderRadius: 8,
      alignItems: 'center',
      marginTop: 10,
    },
    buttonDisabled: {
      opacity: 0.7,
    },
    buttonText: {
      color: 'white',
      fontSize: 18,
      fontWeight: 'bold',
    },
    linkButton: {
      marginTop: 20,
      alignItems: 'center',
    },
    linkText: {
      color: Colors.textSecondary,
      fontSize: 16,
    },
  });
