export type CalhaPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported' | 'unknown';
export type CalhaNotificationPermission = 'granted' | 'default' | 'denied' | 'unsupported';

export interface NotificationDispatchResult {
  sent: boolean;
  permission: CalhaNotificationPermission;
}

interface CalhaNativeBridge {
  getLocationPermission?: () => string;
  getNotificationPermission?: () => string;
  requestPermissions?: () => void;
  openAppSettings?: () => void;
  openAppNotificationSettings?: () => void;
  showNotification?: (title: string, body: string) => boolean;
}

function getNativeBridge(): CalhaNativeBridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {CalhaNative?: CalhaNativeBridge};
  return win.CalhaNative || null;
}

export function getNativeLocationPermission(): CalhaPermissionState | null {
  const native = getNativeBridge();
  if (!native?.getLocationPermission) return null;
  try {
    const state = native.getLocationPermission();
    if (state === 'granted' || state === 'denied' || state === 'prompt') {
      return state;
    }
  } catch {
    // Ignore bridge errors
  }
  return null;
}

export function requestNativeAndroidPermissions(): boolean {
  const native = getNativeBridge();
  if (!native?.requestPermissions) return false;
  try {
    native.requestPermissions();
    return true;
  } catch {
    return false;
  }
}

export function openNativeAppSettings(): boolean {
  const native = getNativeBridge();
  if (!native?.openAppSettings) return false;
  try {
    native.openAppSettings();
    return true;
  } catch {
    return false;
  }
}

export function getNotificationPermission(): CalhaNotificationPermission {
  const native = getNativeBridge();
  if (native?.getNotificationPermission) {
    try {
      const state = native.getNotificationPermission();
      if (state === 'granted' || state === 'denied' || state === 'default') {
        return state;
      }
    } catch {
      // Fallback to web API
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<CalhaNotificationPermission> {
  const native = getNativeBridge();
  if (native?.requestPermissions) {
    try {
      native.requestPermissions();
      return getNotificationPermission();
    } catch {
      // Fallback to web API
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }

  try {
    return await Notification.requestPermission();
  } catch {
    return 'unsupported';
  }
}

export function openNativeNotificationSettings(): boolean {
  const native = getNativeBridge();
  if (native?.openAppNotificationSettings) {
    try {
      native.openAppNotificationSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function sendCalhaNotification(
  title: string,
  body: string,
  tag?: string,
): Promise<NotificationDispatchResult> {
  const native = getNativeBridge();
  if (native?.showNotification) {
    try {
      const sent = native.showNotification(title, body);
      return {
        sent,
        permission: getNotificationPermission(),
      };
    } catch {
      // Fallback to web API
    }
  }

  const current = getNotificationPermission();
  if (current !== 'granted') {
    return {sent: false, permission: current};
  }

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
  };

  if ('serviceWorker' in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && 'showNotification' in registration) {
        await registration.showNotification(title, options);
        return {sent: true, permission: 'granted'};
      }
    } catch {
      // Fallback to Notification constructor below
    }
  }

  try {
    new Notification(title, options);
    return {sent: true, permission: 'granted'};
  } catch {
    return {sent: false, permission: 'granted'};
  }
}
