import { usePathname, useRouter } from 'expo-router';

import { useGameStore } from '@/store/gameStore';

import { BottomNav, type Entry } from './BottomNav';

/** The main menu route (`/menu`) is merged: Settings opens it. */
export const SETTINGS_READY = true;

/**
 * The bottom nav bar on every screen but the main menu and the run screens
 * (there is no way back from a run, and the bar would cover the fight's
 * controls). The hall (`/`) renders its own, with the roster panel toggle.
 */
export function GlobalNav() {
  const pathname = usePathname();
  const router = useRouter();
  const squadCount = useGameStore((s) => s.profile?.squad.length ?? 0);
  if (pathname === '/' || pathname === '/menu' || pathname.startsWith('/run')) return null;
  // The squad is picked on the way into a dungeon (Set out → Choose the squad), so it lights Dungeons.
  const active: Entry | null = pathname === '/inventory' ? 'inventory' : pathname === '/location' || pathname === '/squad' ? 'setOut' : null;
  return (
    <BottomNav
      active={active}
      canSetOut={squadCount > 0}
      settingsReady={SETTINGS_READY}
      onPress={(entry) => {
        if (entry === 'settings') router.push({ pathname: '/menu', params: { from: 'game' } });
        // From any other screen, the nav's panels open in the hall.
        else router.push({ pathname: '/', params: { panel: entry === 'setOut' ? 'setOut' : entry } });
      }}
    />
  );
}
