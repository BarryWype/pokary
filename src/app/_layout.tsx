import { Alegreya_500Medium, Alegreya_700Bold } from '@expo-google-fonts/alegreya';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';

import { colors, fonts } from '@/theme';

const screenOptions = {
  headerStyle: { backgroundColor: colors.wood },
  headerTintColor: colors.parchment,
  headerTitleStyle: { fontFamily: fonts.body, fontSize: 26 },
  headerBackTitleStyle: { fontFamily: fonts.body },
  contentStyle: { backgroundColor: colors.parchment },
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.body]: require('../../assets/fonts/FantaisieArtistique.ttf'),
    [fonts.serif]: Alegreya_500Medium,
    [fonts.serifBold]: Alegreya_700Bold,
  });
  // On a load error, fall back to the system font rather than a blank screen.
  if (!fontsLoaded && !fontError) return null;
  return <Stack screenOptions={screenOptions} />;
}
