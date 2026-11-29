import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useGameStore } from '@/store/gameStore';

type RunScreen = 'map' | 'fight' | 'room' | 'summary';

/**
 * Sends the run to the screen its state asks for: a fight in progress, a
 * room's choice, the summary once it's over, the map otherwise. Returns the
 * run when this screen is the right one, null while it moves on.
 */
export function useRunRoute(here: RunScreen) {
  const router = useRouter();
  const run = useGameStore((s) => s.run);
  const wanted: RunScreen | 'home' = !run
    ? 'home'
    : run.pending?.kind === 'fight'
      ? 'fight'
      : run.status !== 'exploring'
        ? 'summary'
        : run.pending
          ? 'room'
          : 'map';
  useEffect(() => {
    if (wanted === here) return;
    if (wanted === 'home') router.dismissTo('/');
    else router.replace(`/run/${wanted}`);
  }, [wanted, here, router]);
  return wanted === here ? run : null;
}
