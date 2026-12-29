import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';
import { useIsFocused } from '@react-navigation/native';

/**
 * Android back button / back swipe closes something open inside a screen (an edit form, a full list) instead of
 * leaving the screen. Only the screen you are looking at reacts: tabs stay mounted, so without the focus check a
 * hidden tab would swallow the back swipe meant for the visible one.
 */
export function useBackClose(open: boolean, close: () => void) {
  const focused = useIsFocused();
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open || !focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { latest.current(); return true; });
    return () => sub.remove();
  }, [open, focused]);
}
