import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { Share } from '@capacitor/share';
import { StatusBar, Style } from '@capacitor/status-bar';
import { ANTIGRAVITY_WEB_APP_URL } from '../domain/catalogs';
import { upgradeAntigravityPortalUrl } from '../domain/migrations';

interface PortalBrowserPlugin {
  open(options: { url: string; toolbarColor?: string; isDark?: boolean }): Promise<void>;
}

const PortalBrowser = registerPlugin<PortalBrowserPlugin>('PortalBrowser');

export const isNativeAndroid = () => Capacitor.isNativePlatform();

export async function hapticTap(enabled: boolean, heavy = false): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeAndroid()) {
      await Haptics.impact({ style: heavy ? ImpactStyle.Medium : ImpactStyle.Light });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(heavy ? 24 : 10);
    }
  } catch {
    // ignore unsupported device errors
  }
}

export async function hapticSuccess(enabled: boolean): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeAndroid()) {
      await Haptics.notification({ type: NotificationType.Success });
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([15, 30, 22]);
    }
  } catch {
    // ignore
  }
}

export async function syncStatusBar(mode: 'light' | 'dark', bgColor: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await StatusBar.setStyle({ style: mode === 'dark' ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: bgColor });
  } catch {
    // ignore
  }
}

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return ANTIGRAVITY_WEB_APP_URL;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return upgradeAntigravityPortalUrl(withScheme);
}

/**
 * Opens Google Antigravity Web App (or any portal bookmark) directly in Chrome Custom Tabs
 * via our native PortalBrowser plugin (no translucent trampoline activity), keeping the
 * web app session alive across background/foreground switches without refreshing or resetting.
 */
export async function openInAppBrowser(url: string, toolbarColor?: string): Promise<void> {
  const safeUrl = normalizeUrl(url);
  if (isNativeAndroid()) {
    const isDark =
      typeof document !== 'undefined' && document.documentElement.dataset.mode === 'dark';
    const resolvedColor = toolbarColor || (isDark ? '#161412' : '#f6f1e7');

    try {
      await PortalBrowser.open({
        url: safeUrl,
        toolbarColor: resolvedColor,
        isDark,
      });
      return;
    } catch {
      // fall back to Capacitor Browser plugin if native plugin is unavailable
    }

    try {
      await Browser.open({
        url: safeUrl,
        presentationStyle: 'popover',
        toolbarColor: resolvedColor,
      });
      return;
    } catch {
      // fallback below
    }
  }
  window.open(safeUrl, '_blank', 'noopener,noreferrer');
}

export async function exportJsonFile(fileName: string, content: string): Promise<'shared' | 'downloaded'> {
  if (isNativeAndroid()) {
    try {
      const res = await Filesystem.writeFile({
        path: fileName,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'LifeRPG 存档备份',
        text: '人生控制台 JSON 备份文件',
        url: res.uri,
        dialogTitle: '保存或发送存档备份',
      });
      return 'shared';
    } catch {
      // fall through to download
    }
  }
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  return 'downloaded';
}

export function registerBackButton(handler: () => boolean): () => void {
  if (!isNativeAndroid()) return () => {};
  let removed = false;
  let handleRef: { remove: () => Promise<void> } | null = null;
  CapApp.addListener('backButton', () => {
    const consumed = handler();
    if (!consumed) {
      CapApp.minimizeApp().catch(() => CapApp.exitApp());
    }
  }).then((h) => {
    if (removed) h.remove();
    else handleRef = h;
  });
  return () => {
    removed = true;
    handleRef?.remove();
  };
}
