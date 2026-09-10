import { useState, useEffect } from 'react';
import { db } from './firebase';
import { enableNetwork, disableNetwork, waitForPendingWrites } from 'firebase/firestore';

const STORAGE_KEY_FORCED_OFFLINE = 'cgna_forced_offline_mode';
const STORAGE_KEY_LAST_SYNC = 'cgna_last_sync_timestamp';

export interface OfflineState {
  isOnline: boolean;
  isForcedOffline: boolean;
  isSyncing: boolean;
  lastSyncAt: number | null;
  syncSuccess: boolean;
  syncMessage: string | null;
}

type OfflineListener = (state: OfflineState) => void;

class OfflineManager {
  private state: OfflineState = {
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isForcedOffline: typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY_FORCED_OFFLINE) === 'true' : false,
    isSyncing: false,
    lastSyncAt: typeof localStorage !== 'undefined' ? Number(localStorage.getItem(STORAGE_KEY_LAST_SYNC)) || null : null,
    syncSuccess: false,
    syncMessage: null,
  };

  private listeners = new Set<OfflineListener>();

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);

      // Apply initial network state if forced offline was previously enabled
      if (this.state.isForcedOffline) {
        disableNetwork(db).catch(console.error);
      }
    }
  }

  public getState(): OfflineState {
    return { ...this.state };
  }

  public subscribe(listener: OfflineListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const currentState = this.getState();
    this.listeners.forEach((l) => l(currentState));
  }

  private handleOnline = () => {
    this.state.isOnline = true;
    if (!this.state.isForcedOffline) {
      enableNetwork(db).catch(console.error);
    }
    this.notify();
  };

  private handleOffline = () => {
    this.state.isOnline = false;
    this.notify();
  };

  /**
   * Toggle Campo / Forced Offline Mode.
   * When enabled, cuts network traffic to Firestore so unstable connections do not hang the UI.
   */
  public async setForcedOffline(forced: boolean): Promise<void> {
    this.state.isForcedOffline = forced;
    localStorage.setItem(STORAGE_KEY_FORCED_OFFLINE, String(forced));

    try {
      if (forced) {
        await disableNetwork(db);
      } else {
        if (navigator.onLine) {
          await enableNetwork(db);
        }
      }
    } catch (err) {
      console.error('Error toggling network mode:', err);
    }

    this.notify();
  }

  /**
   * Manually synchronize all local writes to Firebase Cloud.
   * Enables network, waits for all pending writes to upload, and updates last sync timestamp.
   */
  public async syncNow(): Promise<{ success: boolean; message: string }> {
    if (this.state.isSyncing) {
      return { success: false, message: 'Sincronização já em andamento.' };
    }

    if (!navigator.onLine) {
      return { 
        success: false, 
        message: 'Sem sinal de internet. Conecte-se a uma rede para sincronizar.' 
      };
    }

    this.state.isSyncing = true;
    this.state.syncSuccess = false;
    this.state.syncMessage = 'Sincronizando coletas com a nuvem...';
    this.notify();

    try {
      // Re-enable network to Firestore
      await enableNetwork(db);

      // Wait for all writes that were queued locally while offline
      await waitForPendingWrites(db);

      const now = Date.now();
      this.state.lastSyncAt = now;
      this.state.syncSuccess = true;
      this.state.syncMessage = 'Coletas sincronizadas com sucesso!';
      localStorage.setItem(STORAGE_KEY_LAST_SYNC, String(now));

      // If user had forced offline mode, turn it off since we are now online and synced
      if (this.state.isForcedOffline) {
        this.state.isForcedOffline = false;
        localStorage.setItem(STORAGE_KEY_FORCED_OFFLINE, 'false');
      }

      // Reset success message after 4 seconds
      setTimeout(() => {
        this.state.syncSuccess = false;
        this.state.syncMessage = null;
        this.notify();
      }, 4000);

      return { success: true, message: 'Coletas sincronizadas com sucesso!' };
    } catch (error: any) {
      console.error('Sync failed:', error);
      this.state.syncSuccess = false;
      this.state.syncMessage = error?.message || 'Falha ao sincronizar com a nuvem.';
      return { success: false, message: this.state.syncMessage || 'Falha ao sincronizar' };
    } finally {
      this.state.isSyncing = false;
      this.notify();
    }
  }
}

export const offlineManager = new OfflineManager();

/**
 * Custom React Hook to observe offline/online status and trigger manual sync
 */
export function useOfflineStatus() {
  const [state, setState] = useState<OfflineState>(offlineManager.getState());

  useEffect(() => {
    return offlineManager.subscribe(setState);
  }, []);

  return {
    ...state,
    setForcedOffline: (forced: boolean) => offlineManager.setForcedOffline(forced),
    syncNow: () => offlineManager.syncNow(),
  };
}
