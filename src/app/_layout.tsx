import { Alegreya_500Medium, Alegreya_700Bold } from '@expo-google-fonts/alegreya';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSyncExternalStore } from 'react';
import { View } from 'react-native';

import { SettingsButton } from '@/components/SettingsButton';
import { GlobalNav } from '@/components/village/GlobalNav';
import { useGameStore } from '@/store/gameStore';

import { fonts, ui } from '@/theme';

const screenOptions = {
  headerStyle: { backgroundColor: ui.background },
  headerTintColor: ui.text,
  headerTitleStyle: { fontFamily: fonts.body, fontSize: 26 },
  headerBackTitleStyle: { fontFamily: fonts.body },
  headerTransparent: false,
  contentStyle: { backgroundColor: ui.background },
  /** The cog to the main menu, on every screen with a header. */
  headerRight: () => <SettingsButton />,
};

const onHydrated = (done: () => void) => useGameStore.persist.onFinishHydration(done);
const hasHydrated = () => useGameStore.persist.hasHydrated();

/** Inside a run there is no way back but the map's own buttons. */
const inRun = { headerShown: false, gestureEnabled: false };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.body]: require('../../assets/fonts/FantaisieArtistique.ttf'),
    [fonts.serif]: Alegreya_500Medium,
    [fonts.serifBold]: Alegreya_700Bold,
  });
  // The save loads before the first screen draws, so a run in progress resumes where it was.
  const hydrated = useSyncExternalStore(onHydrated, hasHydrated);
  // On a load error, fall back to the system font rather than a blank screen.
  if ((!fontsLoaded && !fontError) || !hydrated) return null;
  return (
    <>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        <Stack screenOptions={screenOptions}>
          <Stack.Screen name="menu" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="location" options={{ title: 'Set out' }} />
          <Stack.Screen name="squad" options={{ title: 'The Squad' }} />
          <Stack.Screen name="hero" options={{ title: 'Mercenary', headerShown: false }} />
          <Stack.Screen name="inventory" options={{ title: 'Inventory' }} />
        <Stack.Screen name="dishes" options={{ headerShown: false }} />
          <Stack.Screen name="shop" options={{ title: 'The Store' }} />
          <Stack.Screen name="dev-fx" options={{ title: 'Effects' }} />
          <Stack.Screen name="run/map" options={inRun} />
          <Stack.Screen name="run/fight" options={inRun} />
          <Stack.Screen name="run/room" options={inRun} />
          <Stack.Screen name="run/summary" options={inRun} />
        </Stack>
        {/* The bottom nav bar rides under every screen but the menu and the run's. */}
        <GlobalNav />
      </View>
    </>
  );
}
