import { GENERIC_EDU_EXTRACT_SCRIPT } from '../domain/eduImport';
import type { EduAdapterManifest, EduSchoolPreset, RemoteEduAdapterDef } from '../domain/types';

export interface EduAdapterEntry {
  id: string;
  name: string;
  description: string;
  source: 'builtin' | 'remote';
  urlPatterns?: string[];
  extractScript: string;
}

/**
 * Built-in offline edu import adapters.
 * Add new system-specific adapters (e.g. zfsoft, qzdatasoft, urp) right here
 * or load them dynamically from an optional HTTPS manifest.
 */
export const BUILTIN_EDU_ADAPTERS: EduAdapterEntry[] = [
  {
    id: 'generic-table',
    name: '通用 HTML 课表表格（自动识别）',
    description: '兼容绝大多数包含星期表头的教务个人课表页（支持同源 iframe）',
    source: 'builtin',
    extractScript: GENERIC_EDU_EXTRACT_SCRIPT,
  },
];

/** Built-in school/portal starting presets (users can also type any custom URL). */
export const BUILTIN_EDU_SCHOOL_PRESETS: EduSchoolPreset[] = [
  {
    id: 'custom',
    name: '自定义教务网址',
    url: '',
    adapterId: 'generic-table',
    desktopMode: false,
    note: '输入你学校教务系统 / 统一身份认证登录地址',
  },
];

export function wrapCustomAdapterScript(adapter: RemoteEduAdapterDef): string {
  return `(function () {
  try {
    var fn = function (doc, win) {
      ${adapter.script}
    };
    var result = fn(document, window);
    if (typeof result === 'string') return result;
    return JSON.stringify({
      ok: true,
      adapterId: ${JSON.stringify(adapter.id)},
      url: location.href,
      courses: Array.isArray(result) ? result : (result && result.courses ? result.courses : [])
    });
  } catch (e) {
    return JSON.stringify({
      ok: false,
      adapterId: ${JSON.stringify(adapter.id)},
      url: location.href,
      error: e && e.message ? String(e.message) : String(e)
    });
  }
})();`;
}

export function getAllEduAdapters(manifest?: EduAdapterManifest): EduAdapterEntry[] {
  const remote: EduAdapterEntry[] = (manifest?.adapters || []).map((a) => ({
    id: a.id,
    name: a.name,
    description: a.description || '来自远程 HTTPS 清单的自定义解析适配器',
    source: 'remote',
    urlPatterns: a.urlPatterns,
    extractScript: wrapCustomAdapterScript(a),
  }));
  return [...remote, ...BUILTIN_EDU_ADAPTERS];
}

export function getAllSchoolPresets(manifest?: EduAdapterManifest): EduSchoolPreset[] {
  return [...(manifest?.schools || []), ...BUILTIN_EDU_SCHOOL_PRESETS];
}

export function resolveEduAdapter(
  adapterId: string | undefined,
  url: string,
  manifest?: EduAdapterManifest
): EduAdapterEntry {
  const all = getAllEduAdapters(manifest);
  if (adapterId && adapterId !== 'auto') {
    const exact = all.find((a) => a.id === adapterId);
    if (exact) return exact;
  }
  const lowerUrl = url.toLowerCase();
  const matched = all.find((a) =>
    (a.urlPatterns || []).some((p) => lowerUrl.includes(p.toLowerCase()))
  );
  return matched || BUILTIN_EDU_ADAPTERS[0];
}
