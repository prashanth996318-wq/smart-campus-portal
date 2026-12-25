import { apiClient } from '@/services/api';

export interface PushConfigStatus {
  enabled: boolean;
  configured: boolean;
  reason: string;
  registeredDevicesCount?: number;
}

export interface PushDevice {
  _id: string;
  deviceLabel: string;
  endpointHost: string;
  isActive: boolean;
  lastUsedAt: string;
  createdAt: string;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function detectDeviceLabel(): string {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android Browser';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Safari';
  if (/Edg\//i.test(ua)) return 'Edge Desktop';
  if (/Chrome\//i.test(ua)) return 'Chrome Desktop';
  if (/Firefox\//i.test(ua)) return 'Firefox Browser';
  return 'Web Browser';
}

export const pushService = {
  async getPublicKey(): Promise<{ enabled: boolean; configured: boolean; publicKey: string | null; reason: string }> {
    const res = await apiClient.get('/push/public-key');
    return res.data.data;
  },

  async getStatus(): Promise<PushConfigStatus> {
    const res = await apiClient.get('/push/status');
    return res.data.data;
  },

  async listDevices(): Promise<PushDevice[]> {
    const res = await apiClient.get('/push/devices');
    return res.data.data || [];
  },

  async subscribeServer(subscription: PushSubscription, deviceLabel?: string): Promise<PushDevice> {
    const json = subscription.toJSON();
    const res = await apiClient.post('/push/subscribe', {
      endpoint: json.endpoint,
      keys: json.keys,
      deviceLabel: deviceLabel || detectDeviceLabel(),
    });
    return res.data.data;
  },

  async removeDevice(id: string): Promise<void> {
    await apiClient.delete(`/push/subscriptions/${id}`);
  },

  async unsubscribeEndpoint(endpoint: string): Promise<void> {
    await apiClient.post('/push/unsubscribe-endpoint', { endpoint });
  },

  async sendTestNotification(): Promise<{ sent: number; failed: number; totalDevices: number }> {
    const res = await apiClient.post('/push/test');
    return res.data.data;
  },

  async getCurrentBrowserSubscription(): Promise<PushSubscription | null> {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
  },

  async enableCurrentDevice(): Promise<PushDevice> {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      throw new Error('This browser does not support Web Push notifications.');
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error(
        permission === 'denied'
          ? 'Notification permission is blocked in browser settings.'
          : 'Notification permission was not granted.'
      );
    }

    const keyInfo = await this.getPublicKey();
    if (!keyInfo.configured || !keyInfo.publicKey) {
      throw new Error(keyInfo.reason || 'Push notifications are not configured on the server.');
    }

    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const applicationServerKey = urlBase64ToUint8Array(keyInfo.publicKey);
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as unknown as BufferSource,
      });
    }

    return this.subscribeServer(sub);
  },

  async disableCurrentDevice(): Promise<void> {
    const sub = await this.getCurrentBrowserSubscription();
    if (sub) {
      const endpoint = sub.endpoint;
      try {
        await this.unsubscribeEndpoint(endpoint);
      } finally {
        await sub.unsubscribe().catch(() => {});
      }
    }
  },
};
