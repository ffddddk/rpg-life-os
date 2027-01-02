import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  CopyCheck,
  FileUp,
  Globe,
  ImagePlus,
  MonitorSmartphone,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  clonePeriodSlots,
  formatActiveWeeks,
  formatPeriodRange,
  formatTermWeekBadge,
  parseWeekRanges,
  PERIOD_PRESETS,
  resolvePeriodTime,
} from '../domain/academic';
import { STAT_META } from '../domain/catalogs';
import { toLocalDateKey, WEEKDAY_SHORT_ZH } from '../domain/dates';
import {
  eduCoursesToDrafts,
  fetchEduManifestFromHttps,
  parseEduScriptResult,
} from '../domain/eduImport';
import { markDuplicates, parseFreeTextToDrafts } from '../domain/importer';
import {
  deduplicateImportDrafts,
  detectDraftTimeConflicts,
} from '../domain/scheduleAudit';
import {
  parseMultiCourseCardText,
  recognizeSingleCellCourseCardsFromCanvas,
  recognizeTimetableGridFromCanvas,
} from '../domain/timetableGrid';
import type { Difficulty, ImportDraftItem, StatKey } from '../domain/types';
import {
  getAllEduAdapters,
  getAllSchoolPresets,
  resolveEduAdapter,
} from '../registries/eduAdapterRegistry';
import { autoDetectAndParse } from '../registries/importerRegistry';
import { useGameStore } from '../state/useGameStore';
import { isEduWebViewSupported, openEduWebViewImporter } from '../utils/eduWebView';

interface QuickImportModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportMode = 'edu' | 'ocr' | 'text' | 'file';

const MAX_GRID_SIDE = 2400;
const MAX_FALLBACK_SIDE = 2000;

/** Draws the selected photo/screenshot onto a rotated Canvas preserving thin grid borders. */
async function loadRotatedCanvas(
  file: File,
  rotationDeg = 0,
  maxSide = MAX_GRID_SIDE
): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const normalizedRot = ((rotationDeg % 360) + 360) % 360;
      const swapAxes = normalizedRot === 90 || normalizedRot === 270;

      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      const maxSrc = Math.max(srcW, srcH, 1);

      let scale = 1;
      if (maxSrc > maxSide) {
        scale = maxSide / maxSrc;
      }

      const drawW = Math.max(1, Math.round(srcW * scale));
      const drawH = Math.max(1, Math.round(srcH * scale));
      const canvasW = swapAxes ? drawH : drawW;
      const canvasH = swapAxes ? drawW : drawH;

      const canvas = document.createElement('canvas');
      canvas.width = canvasW;
      canvas.height = canvasH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('无法创建画布预处理图片'));
        return;
      }

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasW, canvasH);
      ctx.save();
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.rotate((normalizedRot * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
      URL.revokeObjectURL(url);
      resolve(canvas);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片读取失败'));
    };
    img.src = url;
  });
}

/** Preprocesses a non-grid screenshot on Canvas for free-text OCR fallback. */
function canvasToHighContrastUrl(src: HTMLCanvasElement): string {
  const maxSrc = Math.max(src.width, src.height, 1);
  let scale = 1;
  if (maxSrc > MAX_FALLBACK_SIDE) {
    scale = MAX_FALLBACK_SIDE / maxSrc;
  } else if (src.width < 1200) {
    scale = Math.min(2, 1400 / Math.max(src.width, 1));
  }
  const w = Math.max(1, Math.round(src.width * scale));
  const h = Math.max(1, Math.round(src.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return src.toDataURL('image/png');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(src, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 132));
    d[i] = d[i + 1] = d[i + 2] = boosted;
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

const SAMPLE_TEXT = `周一 08:30-10:05 信号与系统 @教一105
周三 14:00-15:40 数据结构实验 @实验楼302
明天 截止 电子电路实验报告 #作业 A
周五 19:00 慢跑5公里 #运动 B`;

export function QuickImportModal({ open, onClose }: QuickImportModalProps) {
  const quests = useGameStore((s) => s.save.quests);
  const academic = useGameStore((s) => s.save.preferences.academic);
  const eduConfig = useGameStore((s) => s.save.preferences.eduImport);
  const updateAcademicConfig = useGameStore((s) => s.updateAcademicConfig);
  const updateEduImportConfig = useGameStore((s) => s.updateEduImportConfig);
  const importDrafts = useGameStore((s) => s.importDrafts);
  const showToast = useGameStore((s) => s.showToast);

  const [mode, setMode] = useState<ImportMode>('ocr');
  const [eduUrl, setEduUrl] = useState(eduConfig.lastUrl || '');
  const [eduSchoolName, setEduSchoolName] = useState(eduConfig.lastSchoolName || '');
  const [eduAdapterId, setEduAdapterId] = useState(eduConfig.lastAdapterId || 'auto');
  const [eduDesktopMode, setEduDesktopMode] = useState(Boolean(eduConfig.desktopMode));
  const [eduLoading, setEduLoading] = useState(false);
  const [eduPasteOpen, setEduPasteOpen] = useState(false);
  const [eduRawPayload, setEduRawPayload] = useState('');
  const [manifestOpen, setManifestOpen] = useState(false);
  const [manifestUrlInput, setManifestUrlInput] = useState(eduConfig.manifestUrl || '');
  const [manifestLoading, setManifestLoading] = useState(false);
  const [rawText, setRawText] = useState('');
  const [drafts, setDrafts] = useState<ImportDraftItem[]>([]);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrProgress, setOcrProgress] = useState(0);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoRotation, setPhotoRotation] = useState(0);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  if (!open) return null;

  const todayKey = toLocalDateKey();
  const todayWeekBadge = formatTermWeekBadge(todayKey, academic);
  const firstSlot = academic.periodSlots[0];
  const eduNativeSupported = isEduWebViewSupported();
  const eduPresets = getAllSchoolPresets(eduConfig.cachedManifest);
  const eduAdapters = getAllEduAdapters(eduConfig.cachedManifest);

  const handleEduPayload = (payload: string, sourceUrl?: string) => {
    const res = parseEduScriptResult(payload, sourceUrl);
    if (!res.ok || res.courses.length === 0) {
      showToast('教务课表解析失败', res.message || '未识别到有效课程，请确认已切换到个人课表页', 'warn');
      return;
    }
    const items = eduCoursesToDrafts(res.courses, academic.periodSlots);
    applyParsed(items);
    showToast(
      `已解析 ${items.length} 门次课程`,
      `适配器：${res.adapterId} · 请核对后安全合并`,
      'loot'
    );
  };

  const handleLaunchEduWebView = async () => {
    const trimmed = eduUrl.trim();
    if (!trimmed) {
      showToast('请先输入教务网址', '例如 https://jwgl.你的学校.edu.cn', 'warn');
      return;
    }
    const normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const adapter = resolveEduAdapter(eduAdapterId, normalizedUrl, eduConfig.cachedManifest);

    updateEduImportConfig({
      lastUrl: normalizedUrl,
      lastSchoolName: eduSchoolName.trim() || undefined,
      lastAdapterId: eduAdapterId,
      desktopMode: eduDesktopMode,
    });

    setEduLoading(true);
    try {
      const result = await openEduWebViewImporter({
        url: normalizedUrl,
        schoolName: eduSchoolName.trim() || undefined,
        desktopMode: eduDesktopMode,
        extractScript: adapter.extractScript,
      });
      if (result.url) setEduUrl(result.url);
      if (typeof result.desktopMode === 'boolean') {
        setEduDesktopMode(result.desktopMode);
        updateEduImportConfig({
          lastUrl: result.url || normalizedUrl,
          desktopMode: result.desktopMode,
        });
      }
      if (result.status === 'ok' && result.payload) {
        setEduRawPayload(result.payload.slice(0, 1200));
        handleEduPayload(result.payload, result.url || normalizedUrl);
      } else if (result.status === 'error') {
        showToast('教务浏览器提示', result.error || '未能提取到课表', 'warn');
        if (!eduNativeSupported) setEduPasteOpen(true);
      }
    } catch (err) {
      showToast('打开教务浏览器失败', err instanceof Error ? err.message : '未知错误', 'warn');
    } finally {
      setEduLoading(false);
    }
  };

  const handleFetchManifest = async () => {
    const url = manifestUrlInput.trim();
    if (!url) {
      showToast('请输入 HTTPS 清单地址', '', 'warn');
      return;
    }
    setManifestLoading(true);
    try {
      const manifest = await fetchEduManifestFromHttps(url);
      updateEduImportConfig({
        manifestUrl: url,
        cachedManifest: manifest,
        manifestFetchedAt: new Date().toISOString(),
      });
      showToast(
        '适配清单已更新',
        `版本 v${manifest.version} · 学校 ${manifest.schools?.length || 0} · 适配器 ${manifest.adapters?.length || 0}`,
        'loot'
      );
    } catch (err) {
      showToast('清单拉取失败', err instanceof Error ? err.message : '请检查地址或网络', 'warn');
    } finally {
      setManifestLoading(false);
    }
  };

  const handleClearManifest = () => {
    updateEduImportConfig({
      manifestUrl: undefined,
      cachedManifest: undefined,
      manifestFetchedAt: undefined,
    });
    setManifestUrlInput('');
    setEduAdapterId('auto');
    showToast('已清除远程适配缓存', '已恢复为纯离线内置模式', 'info');
  };

  const applyParsed = (items: ImportDraftItem[]) => {
    const marked = markDuplicates(items, quests);
    setDrafts(marked);
    if (marked.length === 0) {
      showToast('暂未解析出有效条目', '可手动微调文本格式后再试', 'warn');
    }
  };

  const applyPeriodPresetQuick = (presetId: string) => {
    const preset = PERIOD_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const nextSlots = clonePeriodSlots(preset.slots);
    updateAcademicConfig({ periodSlots: nextSlots });
    // Immediately remap any previewed drafts that carry periodRange
    if (drafts.length > 0) {
      const remapped = drafts.map((d) => {
        if (!d.periodRange) return d;
        const resolved = resolvePeriodTime(d.periodRange, nextSlots);
        return resolved ? { ...d, startTime: resolved.startTime, endTime: resolved.endTime } : d;
      });
      setDrafts(markDuplicates(remapped, quests));
    }
    showToast(`已应用「${preset.name}」`, '预览中的节次时间已同步更新', 'info');
  };

  const runOcrOnFile = async (file: File, rotationDeg: number) => {
    setOcrLoading(true);
    setOcrProgress(5);
    setOcrStatus('正在检测课表网格结构...');
    try {
      const canvas = await loadRotatedCanvas(file, rotationDeg, MAX_GRID_SIDE);

      // 1. Try precision grid-based timetable OCR first
      const gridResult = await recognizeTimetableGridFromCanvas(
        canvas,
        academic.periodSlots,
        (status, progress) => {
          setOcrStatus(status);
          setOcrProgress(progress);
        }
      );

      if (gridResult.isGrid && gridResult.drafts.length > 0) {
        setRawText(gridResult.rawText);
        applyParsed(gridResult.drafts);
        showToast(
          `课表识别完成（共 ${gridResult.drafts.length} 门次）`,
          `已按 ${gridResult.stats.rows}×${gridResult.stats.cols} 网格逐格解析并匹配节次时间`,
          'loot'
        );
        return;
      }

      // 2. Try single-cell / cropped multi-course card OCR (splits on thin dashed dividers & upscales cleanly)
      setOcrStatus('未检测到完整表格边框，正在按课程卡片模式识别...');
      setOcrProgress(16);
      const cardResult = await recognizeSingleCellCourseCardsFromCanvas(
        canvas,
        academic.periodSlots,
        (status, progress) => {
          setOcrStatus(status);
          setOcrProgress(progress);
        }
      );

      if (cardResult.drafts.length > 0) {
        setRawText(cardResult.rawText);
        applyParsed(cardResult.drafts);
        showToast(
          `课程卡片识别完成（共 ${cardResult.drafts.length} 门）`,
          '可在预览中补充星期与节次后安全合并',
          'loot'
        );
        return;
      }

      // 3. Fallback to full-image OCR for free-text notes/screenshots
      setOcrStatus('切换为自由文本识别...');
      setOcrProgress(25);
      const text = cardResult.rawText || (await (async () => {
        const processedUrl = canvasToHighContrastUrl(canvas);
        const Tesseract = await import('tesseract.js');
        const result = await Tesseract.recognize(processedUrl, 'chi_sim+eng', {
          logger: (m) => {
            if (typeof m.progress === 'number') {
              setOcrProgress(Math.round(25 + m.progress * 73));
            }
            if (m.status) {
              const label =
                m.status === 'recognizing text'
                  ? '正在识别照片文字...'
                  : m.status === 'loading language traineddata'
                    ? '正在加载中英文字库...'
                    : '正在准备识别引擎...';
              setOcrStatus(label);
            }
          },
        });
        return result.data.text || '';
      })());
      setRawText(text);
      const parsed = parseFreeTextToDrafts(text, todayKey, 'ocr');
      applyParsed(parsed);
      if (parsed.length > 0) {
        setMode('text');
        showToast('识别完成', '已自动比对原课表，请核对后安全合并', 'loot');
      } else {
        showToast('识别完成但未提取到课程', '可尝试旋转照片重试，或手动修改识别文字', 'warn');
      }
    } catch (err) {
      showToast(
        'OCR 识别失败',
        `${err instanceof Error ? err.message : '请检查网络后重试，或粘贴手机自带识图文字'}`,
        'warn'
      );
    } finally {
      setOcrLoading(false);
      setOcrProgress(0);
      setOcrStatus('');
    }
  };

  const handleImagePick = async (file: File) => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    const nextUrl = URL.createObjectURL(file);
    setPhotoFile(file);
    setPhotoPreviewUrl(nextUrl);
    setPhotoRotation(0);
    await runOcrOnFile(file, 0);
  };

  const handleFilePick = async (file: File) => {
    try {
      const content = await file.text();
      setRawText(content.slice(0, 1200));
      applyParsed(autoDetectAndParse(content, file.name, todayKey));
    } catch (err) {
      showToast('文件读取失败', err instanceof Error ? err.message : '格式不支持', 'warn');
    }
  };

  const updateDraft = (id: string, patch: Partial<ImportDraftItem>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const setConflictAction = (d: ImportDraftItem, action: 'skip' | 'update' | 'add') => {
    updateDraft(d.id, {
      conflictAction: action,
      selected: action !== 'skip',
    });
  };

  const setAllMatchedAction = (action: 'skip' | 'update') => {
    setDrafts((prev) =>
      prev.map((d) =>
        d.matchedQuestId
          ? {
              ...d,
              conflictAction: action,
              selected: action !== 'skip',
            }
          : d
      )
    );
  };

  const addCount = drafts.filter(
    (d) => d.selected && (d.conflictAction ?? (d.matchedQuestId ? 'skip' : 'add')) === 'add'
  ).length;
  const updateCount = drafts.filter(
    (d) => d.selected && d.conflictAction === 'update' && d.matchedQuestId
  ).length;
  const skipCount = drafts.length - addCount - updateCount;
  const matchedCount = drafts.filter((d) => Boolean(d.matchedQuestId)).length;
  const exactDuplicateCount = drafts.filter((d) => d.isDuplicate && d.matchType === 'exact').length;
  const draftConflicts = detectDraftTimeConflicts(drafts, quests);
  const actionTotal = addCount + updateCount;

  const handleOneClickDeduplicate = () => {
    const res = deduplicateImportDrafts(drafts);
    if (res.removedCount === 0) {
      showToast('没有可清理的完全重复项', undefined, 'info');
      return;
    }
    setDrafts(markDuplicates(res.drafts, quests));
    showToast(`已一键去重 ${res.removedCount} 条重复项目`, '保留了所有不重复及差异项目', 'loot');
  };

  const handleConfirmImport = () => {
    const res = importDrafts(drafts);
    if (res.added > 0 || res.updated > 0) {
      setDrafts([]);
      setRawText('');
      setPhotoFile(null);
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
        setPhotoPreviewUrl(null);
      }
      setPhotoRotation(0);
      onClose();
    }
  };

  const handleClose = () => {
    if (ocrLoading) return;
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-3"
      style={{
        paddingTop: 'var(--safe-top)',
        paddingLeft: 'var(--safe-left)',
        paddingRight: 'var(--safe-right)',
      }}
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md sm:max-w-lg md:max-w-2xl max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border overflow-hidden animate-pop"
        style={{
          background: 'var(--bg-elevated)',
          borderColor: 'var(--border)',
          paddingBottom: 'var(--safe-bottom)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <Sparkles size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <h3 className="font-bold text-sm leading-tight">魔法抄录台 · 智能导入</h3>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                表格课表逐格识别 · 增量合并保留原记录
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={ocrLoading}
            className="p-1.5 rounded-full disabled:opacity-40"
            style={{ background: 'var(--bg-subtle)' }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Mode tabs */}
        <div className="grid grid-cols-4 gap-1.5 p-3 border-b" style={{ borderColor: 'var(--border)' }}>
          {[
            { id: 'edu', label: '教务导入', icon: Globe },
            { id: 'ocr', label: '拍照/截图', icon: Camera },
            { id: 'text', label: '粘贴文本', icon: Type },
            { id: 'file', label: '.ics/.csv', icon: FileUp },
          ].map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id as ImportMode)}
                className="flex flex-col items-center gap-1 py-2 px-1 rounded-xl text-[11px] font-semibold border transition-colors"
                style={{
                  background: active ? 'var(--accent-soft)' : 'var(--bg)',
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                  borderColor: active ? 'var(--accent)' : 'var(--border)',
                }}
              >
                <Icon size={16} />
                {m.label}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {mode === 'edu' && (
            <div className="space-y-2.5">
              {/* Built-in / remote school & URL card */}
              <div
                className="rounded-2xl border p-3 space-y-2.5 text-[11px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-xs">
                    <Globe size={14} style={{ color: 'var(--accent)' }} />
                    教务网页一键提取
                  </span>
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold"
                    style={{
                      background: eduNativeSupported ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      color: eduNativeSupported ? 'var(--accent)' : 'var(--text-muted)',
                    }}
                  >
                    {eduNativeSupported ? 'Android 原生就绪' : '网页端仅支持粘贴'}
                  </span>
                </div>

                {eduPresets.length > 1 && (
                  <div className="space-y-1">
                    <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>学校预设</label>
                    <select
                      value=""
                      onChange={(e) => {
                        const picked = eduPresets.find((p) => p.id === e.target.value);
                        if (!picked) return;
                        setEduSchoolName(picked.id === 'custom' ? '' : picked.name);
                        if (picked.url) setEduUrl(picked.url);
                        setEduAdapterId(picked.adapterId || 'auto');
                        if (typeof picked.desktopMode === 'boolean') setEduDesktopMode(picked.desktopMode);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-xl border text-xs"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                    >
                      <option value="">选择学校预设快速填入...</option>
                      {eduPresets.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>教务系统 / 统一认证网址</label>
                  <input
                    type="url"
                    value={eduUrl}
                    onChange={(e) => setEduUrl(e.target.value)}
                    placeholder="https://jwgl.example.edu.cn"
                    className="w-full px-2.5 py-2 rounded-xl border text-xs"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>备注名称（可选）</label>
                    <input
                      type="text"
                      value={eduSchoolName}
                      onChange={(e) => setEduSchoolName(e.target.value)}
                      placeholder="如：我的教务"
                      className="w-full px-2 py-1.5 rounded-xl border text-[11px]"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px]" style={{ color: 'var(--text-muted)' }}>解析适配器</label>
                    <select
                      value={eduAdapterId}
                      onChange={(e) => setEduAdapterId(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-xl border text-[11px]"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                    >
                      <option value="auto">自动匹配（推荐）</option>
                      {eduAdapters.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.source === 'remote' ? '[远程] ' : ''}{a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setEduDesktopMode((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-semibold"
                    style={{
                      background: eduDesktopMode ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                      color: eduDesktopMode ? 'var(--accent)' : 'var(--text-muted)',
                      borderColor: eduDesktopMode ? 'var(--accent)' : 'var(--border)',
                    }}
                  >
                    <MonitorSmartphone size={13} />
                    电脑版 UA：{eduDesktopMode ? '已开启' : '关闭'}
                  </button>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    支持同源 iframe · 退出清缓存
                  </span>
                </div>

                <button
                  type="button"
                  disabled={eduLoading}
                  onClick={() => void handleLaunchEduWebView()}
                  className="btn-accent w-full py-2.5 text-xs font-bold disabled:opacity-50"
                >
                  {eduLoading ? '正在打开教务浏览器...' : '打开教务并提取课表'}
                </button>
              </div>

              {/* Paste HTML / JSON fallback (great for desktop / web preview / custom scripts) */}
              <div
                className="rounded-2xl border overflow-hidden"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setEduPasteOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-[11px] font-bold"
                >
                  <span>粘贴课表表格 HTML / WakeUp JSON 解析</span>
                  {eduPasteOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {eduPasteOpen && (
                  <div className="px-3 pb-3 space-y-2 border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                    <textarea
                      rows={4}
                      value={eduRawPayload}
                      onChange={(e) => setEduRawPayload(e.target.value)}
                      placeholder={'支持粘贴：\n1. 教务网页课表的 <table>...</table> HTML\n2. 自定义脚本输出的课程 JSON 数组\n3. WakeUp 兼容的 DxParseBean JSON'}
                      className="w-full p-2 rounded-xl border text-[11px] font-mono leading-relaxed"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                    />
                    <button
                      type="button"
                      onClick={() => handleEduPayload(eduRawPayload, eduUrl.trim() || undefined)}
                      className="btn-soft w-full py-2 text-xs font-bold"
                    >
                      解析教务内容成预览清单
                    </button>
                  </div>
                )}
              </div>

              {/* Optional HTTPS remote manifest updater */}
              <div
                className="rounded-2xl border overflow-hidden"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => setManifestOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-3 py-2.5 text-[11px] font-bold"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <CloudDownload size={13} style={{ color: 'var(--accent)' }} />
                    远程 HTTPS 适配清单（可选）
                  </span>
                  {manifestOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>
                {manifestOpen && (
                  <div className="px-3 pb-3 space-y-2 border-t pt-2.5 text-[10px]" style={{ borderColor: 'var(--border)' }}>
                    <p style={{ color: 'var(--text-muted)' }}>
                      默认纯离线运行；如需热更新特定学校预设或 JS 解析脚本，可填写你信任的 <code>https://</code> JSON 清单地址。
                    </p>
                    <input
                      type="url"
                      value={manifestUrlInput}
                      onChange={(e) => setManifestUrlInput(e.target.value)}
                      placeholder="https://example.com/edu-adapters.json"
                      className="w-full px-2.5 py-1.5 rounded-xl border text-[11px]"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={manifestLoading}
                        onClick={() => void handleFetchManifest()}
                        className="btn-soft flex-1 py-1.5 text-[11px] font-bold disabled:opacity-50"
                      >
                        {manifestLoading ? '拉取中...' : '拉取并更新'}
                      </button>
                      {eduConfig.cachedManifest && (
                        <button
                          type="button"
                          onClick={handleClearManifest}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          <Trash2 size={12} />
                          清除
                        </button>
                      )}
                    </div>
                    {eduConfig.cachedManifest && (
                      <div
                        className="p-2 rounded-xl"
                        style={{ background: 'var(--accent-soft)', color: 'var(--text)' }}
                      >
                        已缓存 v{eduConfig.cachedManifest.version}：学校 {eduConfig.cachedManifest.schools?.length || 0} 所，自定义脚本 {eduConfig.cachedManifest.adapters?.length || 0} 个
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'ocr' && (
            <div className="space-y-3">
              {/* Quick semester week 1 & period time bar */}
              <div
                className="rounded-2xl border p-2.5 space-y-2 text-[10px]"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-bold text-[11px]">
                    <CalendarDays size={12} style={{ color: 'var(--accent)' }} />
                    学期与节次预设
                  </span>
                  <span style={{ color: todayWeekBadge ? 'var(--accent)' : 'var(--text-muted)' }}>
                    {todayWeekBadge ? `今天 · ${todayWeekBadge}` : '未设第1周'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="shrink-0" style={{ color: 'var(--text-muted)' }}>第1周:</label>
                  <input
                    type="date"
                    value={academic.semesterStartDate || ''}
                    onChange={(e) =>
                      updateAcademicConfig({ semesterStartDate: e.target.value || undefined })
                    }
                    className="flex-1 min-w-0 px-2 py-1 rounded-lg border text-[10px]"
                    style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {PERIOD_PRESETS.map((preset) => {
                    const active =
                      firstSlot?.startTime === preset.slots[0].startTime &&
                      firstSlot?.endTime === preset.slots[0].endTime &&
                      academic.periodSlots[2]?.startTime === preset.slots[2].startTime;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPeriodPresetQuick(preset.id)}
                        className="px-2 py-1 rounded-lg border font-semibold"
                        style={{
                          background: active ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                          color: active ? 'var(--accent)' : 'var(--text-muted)',
                          borderColor: active ? 'var(--accent)' : 'var(--border)',
                        }}
                      >
                        {preset.id === 'std_800'
                          ? '8:00起 (08:00–09:40)'
                          : preset.id === 'std_830'
                            ? '8:30起'
                            : '午间13:30'}
                      </button>
                    );
                  })}
                </div>
                <div style={{ color: 'var(--text-muted)' }}>
                  识别出节次后将自动按此时间排课（如 {firstSlot?.label || '1-2节'} → {firstSlot?.startTime || '08:00'}–{firstSlot?.endTime || '09:40'}）。可在「设置 → 课表学期」精细修改每节时间。
                </div>
              </div>

              {/* Dual action buttons: Camera capture + Gallery pick */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={ocrLoading}
                  onClick={() => cameraInputRef.current?.click()}
                  className="border-2 border-dashed rounded-2xl p-4 text-center space-y-1.5 cursor-pointer transition-opacity disabled:opacity-50"
                  style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
                >
                  <Camera size={26} className="mx-auto" style={{ color: 'var(--accent)' }} />
                  <div className="font-bold text-xs">拍照导入</div>
                  <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    直接调用相机拍摄纸质或屏幕课表
                  </p>
                </button>

                <button
                  type="button"
                  disabled={ocrLoading}
                  onClick={() => imgInputRef.current?.click()}
                  className="border-2 border-dashed rounded-2xl p-4 text-center space-y-1.5 cursor-pointer transition-opacity disabled:opacity-50"
                  style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}
                >
                  <ImagePlus size={26} className="mx-auto" style={{ color: 'var(--accent)' }} />
                  <div className="font-bold text-xs">相册选图</div>
                  <p className="text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    支持教务表格课表截图（自动分格）
                  </p>
                </button>
              </div>

              {/* Hidden file inputs */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImagePick(f);
                  e.target.value = '';
                }}
              />
              <input
                ref={imgInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImagePick(f);
                  e.target.value = '';
                }}
              />

              {/* Photo preview & quick rotate controls */}
              {photoPreviewUrl && (
                <div className="rounded-2xl border p-2.5 space-y-2" style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}>
                  <div className="relative overflow-hidden rounded-xl bg-black/5 flex items-center justify-center max-h-44">
                    <img
                      src={photoPreviewUrl}
                      alt="课表照片预览"
                      className="max-h-44 w-auto object-contain transition-transform duration-200"
                      style={{ transform: `rotate(${photoRotation}deg)` }}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={ocrLoading}
                      onClick={() => setPhotoRotation((r) => (r + 90) % 360)}
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl border text-[11px] font-semibold disabled:opacity-40"
                      style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)' }}
                    >
                      <RotateCw size={12} />
                      旋转 {photoRotation}°
                    </button>
                    <button
                      type="button"
                      disabled={ocrLoading || !photoFile}
                      onClick={() => photoFile && void runOcrOnFile(photoFile, photoRotation)}
                      className="flex-1 flex items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-semibold disabled:opacity-40"
                      style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <RefreshCw size={12} />
                      重新识别
                    </button>
                  </div>
                </div>
              )}

              {ocrLoading && (
                <div className="p-3 rounded-xl space-y-2" style={{ background: 'var(--bg-subtle)' }}>
                  <div className="flex justify-between text-xs font-semibold gap-2">
                    <span className="truncate">{ocrStatus}</span>
                    <span className="shrink-0 tabular-nums">{ocrProgress}%</span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--border)' }}>
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${ocrProgress}%`, background: 'var(--accent)' }}
                    />
                  </div>
                </div>
              )}

              <div className="text-[11px] p-2.5 rounded-xl leading-relaxed space-y-1" style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
                <div>
                  ✨ <strong>表格课表精准模式</strong>：自动识别星期表头、左侧节次栏（如 1-2）、单元格内虚线分隔的多门课、周次（如 3-12周 / 8,12周 / 17周）、教师与教室。
                </div>
                <div>
                  🔒 <strong>首次提示</strong>：中文字库首次需联网缓存，之后离线可用；同课程不同周次段（如 3-10周 与 11-18周）会自动分别保留。
                </div>
              </div>
            </div>
          )}

          {mode === 'text' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: 'var(--text-muted)' }}>每行一条，支持星期 / 时间 / @教室 / #标签 / 难度</span>
                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_TEXT);
                    applyParsed(parseFreeTextToDrafts(SAMPLE_TEXT, todayKey, 'text'));
                  }}
                  className="font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  填入示例
                </button>
              </div>
              <textarea
                rows={5}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={'周一 08:30-10:05 高等数学 @教三201\n明天 电子电路实验报告 #作业 A'}
                className="w-full p-2.5 rounded-xl border text-xs leading-relaxed"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
              <button
                type="button"
                onClick={() => {
                  const hasCourseCardCues =
                    /(?:第?[\d,\-–—～~]+\s*[（(]?(?:单|双)?周[)）]?)/.test(rawText) &&
                    !/\d{1,2}[:：]\d{2}/.test(rawText);
                  const parsed = hasCourseCardCues
                    ? parseMultiCourseCardText(rawText, academic.periodSlots)
                    : parseFreeTextToDrafts(rawText, todayKey, photoFile ? 'ocr' : 'text');
                  applyParsed(parsed);
                }}
                className="btn-soft w-full py-2 text-xs font-bold"
              >
                智能解析成预览清单
              </button>
            </div>
          )}

          {mode === 'file' && (
            <div className="space-y-3">
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed rounded-2xl p-6 text-center space-y-2 cursor-pointer"
                style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}
              >
                <FileUp size={28} className="mx-auto" style={{ color: 'var(--accent)' }} />
                <div className="font-bold text-sm">选择 .ics / .csv / .json 文件</div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  兼容 WakeUp 课程表、超级课程表、高校教务系统导出的 <code>.ics</code> 日历文件（100% 精准无误差）。
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ics,.csv,.json,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleFilePick(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          )}

          {/* Editable preview list with non-destructive merge */}
          {drafts.length > 0 && (
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <div
                className="flex items-start gap-2 p-2 rounded-xl text-[10px] leading-relaxed"
                style={{ background: 'var(--accent-soft)', color: 'var(--text)' }}
              >
                <ShieldCheck size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <div>
                  <strong>安全增量合并</strong>：原有未提及的课表与任务会全部保留；匹配到原课程时，选「更新信息」仅修改时间/教室/周次等元数据，<strong>保留原打卡、连胜、子任务与备注</strong>。
                </div>
              </div>

              {draftConflicts.size > 0 && (
                <div
                  className="flex items-start gap-2 p-2 rounded-xl border text-[10px] leading-relaxed"
                  style={{
                    background: 'rgba(239, 68, 68, 0.08)',
                    borderColor: 'rgba(239, 68, 68, 0.35)',
                    color: '#dc2626',
                  }}
                >
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <div>
                    <strong>时间冲突提醒</strong>：预览中有 <strong>{draftConflicts.size}</strong> 条待导入项目与已有课程或本批其他课程时间重叠，请留意下方标红提示。
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs flex-wrap gap-1.5">
                <span className="font-bold">
                  预览（新增 {addCount} · 更新 {updateCount} · 跳过 {skipCount}）
                </span>
                <div className="flex items-center gap-2 text-[10px] font-semibold flex-wrap">
                  {exactDuplicateCount > 0 && (
                    <button
                      type="button"
                      onClick={handleOneClickDeduplicate}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg font-bold"
                      style={{ background: '#f59e0b', color: '#fff' }}
                    >
                      <CopyCheck size={11} />
                      一键去重 ({exactDuplicateCount})
                    </button>
                  )}
                  {matchedCount > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAllMatchedAction('update')}
                        style={{ color: 'var(--accent)' }}
                      >
                        匹配项更新
                      </button>
                      <button
                        type="button"
                        onClick={() => setAllMatchedAction('skip')}
                        style={{ color: 'var(--text-muted)' }}
                      >
                        匹配项跳过
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const allSelected = actionTotal === drafts.length;
                      setDrafts((prev) =>
                        prev.map((d) => {
                          if (allSelected) {
                            return {
                              ...d,
                              selected: false,
                              conflictAction: d.matchedQuestId ? 'skip' : 'add',
                            };
                          }
                          return {
                            ...d,
                            selected: true,
                            conflictAction: d.matchedQuestId
                              ? d.conflictAction === 'skip'
                                ? 'update'
                                : d.conflictAction || 'update'
                              : 'add',
                          };
                        })
                      );
                    }}
                    style={{ color: 'var(--accent)' }}
                  >
                    {actionTotal === drafts.length ? '全部跳过' : '全选'}
                  </button>
                </div>
              </div>

              {drafts.map((d) => {
                const action = d.conflictAction ?? (d.matchedQuestId ? 'skip' : 'add');
                const isActive = d.selected && action !== 'skip';
                const timeConflicts = draftConflicts.get(d.id) || [];
                const hasTimeConflict = timeConflicts.length > 0;
                return (
                  <div
                    key={d.id}
                    className="p-2.5 rounded-xl border space-y-1.5"
                    style={{
                      background: hasTimeConflict ? 'rgba(239, 68, 68, 0.04)' : 'var(--bg)',
                      borderColor: hasTimeConflict
                        ? 'rgba(239, 68, 68, 0.55)'
                        : isActive
                          ? 'var(--accent)'
                          : 'var(--border)',
                      opacity: isActive ? 1 : 0.68,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (d.matchedQuestId) {
                            setConflictAction(d, isActive ? 'skip' : 'update');
                          } else {
                            updateDraft(d.id, { selected: !d.selected, conflictAction: 'add' });
                          }
                        }}
                        className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                        style={{
                          background: isActive ? 'var(--accent)' : 'transparent',
                          borderColor: isActive ? 'var(--accent)' : 'var(--border)',
                          color: '#fff',
                        }}
                      >
                        {isActive && <Check size={12} strokeWidth={3} />}
                      </button>
                      <input
                        type="text"
                        value={d.title}
                        onChange={(e) => updateDraft(d.id, { title: e.target.value })}
                        className="flex-1 min-w-0 text-xs font-bold bg-transparent outline-none"
                        style={{ color: 'var(--text)' }}
                      />
                      {hasTimeConflict && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded shrink-0 bg-red-500/15 text-red-600 font-bold">
                          时间冲突
                        </span>
                      )}
                      {d.isDuplicate && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                            d.matchType === 'exact'
                              ? 'bg-amber-500/15 text-amber-600'
                              : 'bg-sky-500/15 text-sky-600'
                          }`}
                        >
                          {d.matchedQuestId
                            ? d.matchType === 'exact'
                              ? '疑似重复'
                              : '匹配原课程'
                            : '本批重复'}
                        </span>
                      )}
                    </div>

                    {hasTimeConflict && (
                      <div className="pl-7 text-[10px] text-red-600 leading-snug">
                        ⚠️ 与{timeConflicts
                          .slice(0, 2)
                          .map((c) => `「${c.withTitle}」(${c.dayLabel} ${c.timeLabel})`)
                          .join('、')}
                        {timeConflicts.length > 2 ? ` 等 ${timeConflicts.length} 项` : ''}时间重叠
                      </div>
                    )}

                    {d.isDuplicate && !d.matchedQuestId && d.existingSummary && (
                      <div className="pl-7 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {d.existingSummary}（已自动取消勾选，可点上方「一键去重」清理）
                      </div>
                    )}

                    {d.matchedQuestId && (
                      <div className="pl-7 space-y-1">
                        {d.existingSummary && (
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            原记录：{d.existingSummary}
                          </div>
                        )}
                        <div className="flex items-center gap-1 flex-wrap text-[10px]">
                          {[
                            { id: 'skip', label: '跳过(保留原样)' },
                            { id: 'update', label: '更新信息(保留记录)' },
                            { id: 'add', label: '另存新条目' },
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setConflictAction(d, opt.id as 'skip' | 'update' | 'add')}
                              className="px-1.5 py-0.5 rounded-md border font-medium"
                              style={{
                                background: action === opt.id ? 'var(--accent-soft)' : 'var(--bg-elevated)',
                                color: action === opt.id ? 'var(--accent)' : 'var(--text-muted)',
                                borderColor: action === opt.id ? 'var(--accent)' : 'var(--border)',
                              }}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center flex-wrap gap-1.5 pl-7 text-[10px]">
                      {d.repeatDays && d.repeatDays.length > 0 ? (
                        <span className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-subtle)' }}>
                          周{d.repeatDays.map((w) => WEEKDAY_SHORT_ZH[w]).join('/')}
                        </span>
                      ) : d.kind === 'daily' ? (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value === '') return;
                            updateDraft(d.id, { repeatDays: [Number(e.target.value)] });
                          }}
                          className="px-1 py-0.5 rounded border text-[10px]"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          <option value="">补选星期</option>
                          {[1, 2, 3, 4, 5, 6, 0].map((wd) => (
                            <option key={wd} value={wd}>周{WEEKDAY_SHORT_ZH[wd]}</option>
                          ))}
                        </select>
                      ) : null}
                      {d.periodRange ? (
                        <span
                          className="px-1.5 py-0.5 rounded font-semibold"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {formatPeriodRange(d.periodRange)}
                        </span>
                      ) : d.kind === 'daily' && !d.startTime ? (
                        <select
                          value=""
                          onChange={(e) => {
                            const slot = academic.periodSlots.find((s) => s.id === e.target.value);
                            if (!slot) return;
                            updateDraft(d.id, {
                              periodRange: { start: slot.startPeriod, end: slot.endPeriod },
                              startTime: slot.startTime,
                              endTime: slot.endTime,
                            });
                          }}
                          className="px-1 py-0.5 rounded border text-[10px]"
                          style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                        >
                          <option value="">补选节次</option>
                          {academic.periodSlots.map((slot) => (
                            <option key={slot.id} value={slot.id}>
                              {slot.label} ({slot.startTime}–{slot.endTime})
                            </option>
                          ))}
                        </select>
                      ) : null}
                      {d.startTime && (
                        <span className="px-1.5 py-0.5 rounded tabular-nums" style={{ background: 'var(--bg-subtle)' }}>
                          {d.startTime}{d.endTime ? `–${d.endTime}` : ''}
                        </span>
                      )}
                      {d.location && (
                        <span className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-subtle)' }}>
                          @{d.location}
                        </span>
                      )}
                      {d.teacher && (
                        <span className="px-1.5 py-0.5 rounded truncate max-w-[120px]" style={{ background: 'var(--bg-subtle)' }}>
                          {d.teacher}
                        </span>
                      )}
                      <input
                        type="text"
                        defaultValue={formatActiveWeeks(d.activeWeeks)}
                        key={`${d.id}_${(d.activeWeeks || []).join(',')}`}
                        placeholder="周次(如3-12周)"
                        onBlur={(e) => {
                          const val = e.target.value.trim();
                          if (!val) {
                            updateDraft(d.id, { activeWeeks: undefined });
                            return;
                          }
                          const parsed = parseWeekRanges(val);
                          if (parsed) updateDraft(d.id, { activeWeeks: parsed });
                        }}
                        className="w-20 px-1.5 py-0.5 rounded border text-[10px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                      />
                      <select
                        value={d.kind}
                        onChange={(e) => updateDraft(d.id, { kind: e.target.value as ImportDraftItem['kind'] })}
                        className="px-1 py-0.5 rounded border text-[10px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                      >
                        <option value="daily">每周课程/习惯</option>
                        <option value="side">单次待办</option>
                        <option value="main">主线</option>
                      </select>
                      <select
                        value={d.stat}
                        onChange={(e) => updateDraft(d.id, { stat: e.target.value as StatKey })}
                        className="px-1 py-0.5 rounded border text-[10px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                      >
                        {Object.values(STAT_META).map((s) => (
                          <option key={s.key} value={s.key}>{s.label}</option>
                        ))}
                      </select>
                      <select
                        value={d.difficulty}
                        onChange={(e) => updateDraft(d.id, { difficulty: e.target.value as Difficulty })}
                        className="px-1 py-0.5 rounded border text-[10px]"
                        style={{ background: 'var(--bg-elevated)', borderColor: 'var(--border)', color: 'var(--text)' }}
                      >
                        {['D', 'C', 'B', 'A', 'S'].map((lv) => (
                          <option key={lv} value={lv}>{lv}级</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        {drafts.length > 0 && (
          <div className="p-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              disabled={actionTotal === 0}
              onClick={handleConfirmImport}
              className="btn-accent w-full py-2.5 font-bold text-sm disabled:opacity-40"
            >
              确认安全合并（新增 {addCount} · 更新 {updateCount}）
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
