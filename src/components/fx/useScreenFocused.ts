import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Whether the screen is the one shown: looping effects stop (and unmount their sheets) while it isn't. */
export function useScreenFocused() {
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}
