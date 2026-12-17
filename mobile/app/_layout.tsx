import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import { CustomThemeProvider, useTheme } from '../context/ThemeContext';
import { AuthProvider } from '../context/AuthContext';
import { OfflineQueueProvider } from '../context/OfflineQueueContext';
import { NotificationsProvider } from '../context/NotificationsContext';
import NotificationSidebar from '../components/NotificationSidebar';
import { useThemeColors } from '../hooks/useThemeColors';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <CustomThemeProvider>
      <AuthProvider>
        <OfflineQueueProvider>
          <NotificationsProvider>
            <RootLayoutNav />
          </NotificationsProvider>
        </OfflineQueueProvider>
      </AuthProvider>
    </CustomThemeProvider>
  );
}

function RootLayoutNav() {
  const { isDark } = useTheme();
  const Colors = useThemeColors();

  const navTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: Colors.primary,
      background: Colors.background,
      card: Colors.card,
      text: Colors.text,
      border: Colors.border,
    },
  };

  return (
    <NavThemeProvider value={navTheme}>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: Colors.background },
          headerTintColor: Colors.text,
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'Prijava', headerBackTitle: 'Nazad' }} />
        <Stack.Screen name="register" options={{ title: 'Registracija', headerBackTitle: 'Nazad' }} />
        <Stack.Screen
          name="report/[id]"
          options={{ presentation: 'modal', headerShown: true, title: 'Detalji prijave' }}
        />
      </Stack>
      <NotificationSidebar />
    </NavThemeProvider>
  );
}
