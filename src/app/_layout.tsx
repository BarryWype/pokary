import { Alegreya_500Medium, Alegreya_700Bold } from '@expo-google-fonts/alegreya';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

import { colors, fonts } from '@/theme';

const screenOptions = {
  headerStyle: { backgroundColor: colors.wood },
  headerTintColor: colors.parchment,
  headerTitleStyle: { fontFamily: fonts.body, fontSize: 26 },
  headerBackTitleStyle: { fontFamily: fonts.body },
  headerTransparent: false,
  contentStyle: { backgroundColor: colors.parchment },
};

/** Inside a run there is no way back but the map's own buttons. */
const inRun = { headerShown: false, gestureEnabled: false };

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.body]: require('../../assets/fonts/FantaisieArtistique.ttf'),
    [fonts.serif]: Alegreya_500Medium,
    [fonts.serifBold]: Alegreya_700Bold,
  });
  // On a load error, fall back to the system font rather than a blank screen.
  if (!fontsLoaded && !fontError) return null;
  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" options={{ title: 'The Guild Hall' }} />
      <Stack.Screen name="location" options={{ title: 'Set out' }} />
      <Stack.Screen name="squad" options={{ title: 'The Squad' }} />
      <Stack.Screen name="run/map" options={inRun} />
      <Stack.Screen name="run/fight" options={inRun} />
      <Stack.Screen name="run/room" options={inRun} />
      <Stack.Screen name="run/summary" options={inRun} />
    </Stack>
  );
}
