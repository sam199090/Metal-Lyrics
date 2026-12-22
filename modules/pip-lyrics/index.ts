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

const NativeModule =
  Platform.OS === 'ios'
    ? requireNativeModule<NativePipLyricsModule>('PipLyrics')
    : null;

export const PipLyrics = {
  isSupported(): boolean {
    return Platform.OS === 'ios' && Boolean(NativeModule?.isSupported?.());
  },
  async startPiP(payload: LyricsPayload): Promise<boolean> {
    if (!NativeModule) return false;
    return await NativeModule.startPiP(payload);
  },
  updateLyrics(payload: LyricsPayload): void {
    NativeModule?.updateLyrics(payload);
  },
  stopPiP(): void {
    NativeModule?.stopPiP();
  },
};