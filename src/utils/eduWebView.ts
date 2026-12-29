import { Capacitor, registerPlugin } from '@capacitor/core';

export interface EduWebViewOpenOptions {
  url: string;
  schoolName?: string;
  desktopMode?: boolean;
  extractScript: string;
}

export interface EduWebViewResult {
  status: 'ok' | 'cancelled' | 'error';
  payload?: string;
  url?: string;
  desktopMode?: boolean;
  error?: string;
}

interface EduWebViewPluginContract {
  open(options: EduWebViewOpenOptions): Promise<EduWebViewResult>;
}

const EduWebView = registerPlugin<EduWebViewPluginContract>('EduWebView');

export function isEduWebViewSupported(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('EduWebView');
}

export async function openEduWebViewImporter(
  options: EduWebViewOpenOptions
): Promise<EduWebViewResult> {
  if (!isEduWebViewSupported()) {
    return {
      status: 'error',
      error: '当前环境为网页预览，无法直接打开内置教务浏览器。请在 Android APK 中使用，或在下方粘贴网页表格 HTML / 脚本结果。',
    };
  }
  return EduWebView.open(options);
}
