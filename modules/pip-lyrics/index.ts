import { requireNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';

export interface LyricsPayload {
  currentLine: string;
  nextLine?: string;
  title?: string;
  offsetSec?: number;
}

interface NativePipLyricsModule {
  isSupported(): boolean;
  startPiP(payload: LyricsPayload): Promise<boolean>;
  updateLyrics(payload: LyricsPayload): void;
  stopPiP(): void;
}

function getNativeModule(): NativePipLyricsModule | null {
  if (Platform.OS !== 'ios') return null;
  try {
    return requireNativeModule<NativePipLyricsModule>('PipLyrics');
  } catch {
    return null;
  }
}

export const PipLyrics = {
  isSupported(): boolean {
    const mod = getNativeModule();
    return Boolean(mod?.isSupported?.());
  },
  async startPiP(payload: LyricsPayload): Promise<boolean> {
    const mod = getNativeModule();
    if (!mod) return false;
    return await mod.startPiP(payload);
  },
  updateLyrics(payload: LyricsPayload): void {
    getNativeModule()?.updateLyrics(payload);
  },
  stopPiP(): void {
    getNativeModule()?.stopPiP();
  },
};