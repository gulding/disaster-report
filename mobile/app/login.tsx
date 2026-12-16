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

export default function LoginScreen() {
  const Colors = useThemeColors();
  const styles = getStyles(Colors);
  const { createAnonClaimToken } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    const validationError = validateCredentials(email, password, false);
    if (validationError) {
      Alert.alert('Greška', validationError);
      return;
    }

    setLoading(true);
    try {
      const claimToken = await createAnonClaimToken();

      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        Alert.alert('Greška', error.message);
        return;
      }

      if (claimToken) {
        const { error: rpcError } = await supabase.rpc('link_anonymous_reports', {
          p_claim_token: claimToken,
        });
        if (rpcError) {
          console.warn('Linking anonymous reports failed:', rpcError.message);
        }
      }

      router.replace('/(tabs)/profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name="log-in-outline" size={28} color={Colors.primary} />
        </View>
        <Text style={styles.title}>Dobrodošli nazad</Text>
        <Text style={styles.subtitle}>
          Prijavite se na svoj račun kako biste pratili sve prijave.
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
          placeholder="Lozinka"
          placeholderTextColor={Colors.textSecondary}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color={Colors.primaryText} />
          ) : (
            <Text style={styles.buttonText}>Prijavi se</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.linkButton} onPress={() => router.replace('/register')}>
          <Text style={styles.linkText}>Nemate račun? Registrujte se</Text>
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
