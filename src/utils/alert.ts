import { Alert as RNAlert, Platform, type AlertButton } from 'react-native';
import { t } from '../i18n';

/**
 * Drop-in replacement for React Native's Alert. On Android/iOS the native dialog is used. On web, RN's Alert is a
 * no-op and window.confirm is unreliable (embedded browsers and "prevent more dialogs" silently answer Cancel), so
 * the request is handed to the in-app <DialogHost/> mounted in App.tsx. window.confirm is only a last resort.
 */
export interface DialogRequest { title: string; message?: string; buttons: AlertButton[] }
type Listener = (req: DialogRequest) => void;
let host: Listener | null = null;

/** Called by DialogHost when it mounts/unmounts. */
export function setDialogHost(fn: Listener | null) {
  host = fn;
}

function alert(rawTitle: string, rawMessage?: string, rawButtons?: AlertButton[]): void {
  const title = t(rawTitle);
  const message = rawMessage != null ? t(rawMessage) : rawMessage;
  const buttons = rawButtons?.map((b) => (b.text ? { ...b, text: t(b.text) } : b));
  const list = buttons && buttons.length ? buttons : [{ text: t('OK') }];
  // the in-app dialog is used everywhere when mounted: Android's native dialog only fits 3 buttons
  if (host) {
    host({ title, message, buttons: list });
    return;
  }
  if (Platform.OS !== 'web') {
    RNAlert.alert(title, message, buttons);
    return;
  }
  const text = message ? `${title}\n\n${message}` : title;
  const cancel = list.find((b) => b.style === 'cancel');
  const actions = list.filter((b) => b !== cancel);
  if (actions.length === 0 || (actions.length === 1 && !cancel)) {
    window.alert(text);
    (actions[0] ?? cancel)?.onPress?.();
    return;
  }
  const action = actions[actions.length - 1];
  if (window.confirm(`${text}\n\nOK = ${action.text ?? 'OK'}`)) action.onPress?.();
  else cancel?.onPress?.();
}

export const Alert = { alert };
