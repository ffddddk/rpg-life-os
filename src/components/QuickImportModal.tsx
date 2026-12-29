import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FileUp,
  ImagePlus,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { STAT_META } from '../domain/catalogs';
import { toLocalDateKey, WEEKDAY_SHORT_ZH } from '../domain/dates';
import { markDuplicates, parseFreeTextToDrafts } from '../domain/importer';
import type { Difficulty, ImportDraftItem, StatKey } from '../domain/types';
import { autoDetectAndParse } from '../registries/importerRegistry';
import { useGameStore } from '../state/useGameStore';

interface QuickImportModalProps {
  open: boolean;
  onClose: () => void;
}

type ImportMode = 'ocr' | 'text' | 'file';

const MAX_OCR_SIDE = 2000;

/**
 * Preprocess course schedule photo/screenshot on Canvas for higher OCR legibility.
 * - Supports 0/90/180/270 deg rotation for sideways photos.
 * - Downscales huge phone camera images (>2000px) to prevent WebView OOM.
 * - Gently upscales small screenshots for better character recognition.
 */
async function preprocessImageForOcr(file: File, rotationDeg = 0): Promise<string> {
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
      if (maxSrc > MAX_OCR_SIDE) {
        scale = MAX_OCR_SIDE / maxSrc;
      } else if (srcW < 1200) {
        scale = Math.min(2, 1400 / Math.max(srcW, 1));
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

      const imageData = ctx.getImageData(0, 0, canvasW, canvasH);
      const d = imageData.data;
      // Grayscale + mild contrast boost for photographed/screenshot schedules
      for (let i = 0; i < d.length; i += 4) {
        const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const boosted = Math.max(0, Math.min(255, (gray - 128) * 1.35 + 132));
        d[i] = d[i + 1] = d[i + 2] = boosted;
      }
      ctx.putImageData(imageData, 0, 0);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片读取失败'));
    };
    img.src = url;
  });
}

const SAMPLE_TEXT = `周一 08:30-10:05 信号与系统 @教一105
周三 14:00-15:40 数据结构实验 @实验楼302
明天 截止 电子电路实验报告 #作业 A
周五 19:00 慢跑5公里 #运动 B`;

export function QuickImportModal({ open, onClose }: QuickImportModalProps) {
  const quests = useGameStore((s) => s.save.quests);
  const importDrafts = useGameStore((s) => s.importDrafts);
  const showToast = useGameStore((s) => s.showToast);

  const [mode, setMode] = useState<ImportMode>('ocr');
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

  // Clean up object URL when preview changes or unmounts
  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    };
  }, [photoPreviewUrl]);

  if (!open) return null;

  const applyParsed = (items: ImportDraftItem[]) => {
    const marked = markDuplicates(items, quests);
    setDrafts(marked);
    if (marked.length === 0) {
      showToast('暂未解析出有效条目', '可手动微调文本格式后再试', 'warn');
    }
  };

  const runOcrOnFile = async (file: File, rotationDeg: number) => {
    setOcrLoading(true);
    setOcrProgress(5);
    setOcrStatus('正在优化照片尺寸与对比度...');
    try {
      const processedUrl = await preprocessImageForOcr(file, rotationDeg);
      setOcrStatus('正在加载本地 OCR 引擎（首次需联网缓存中文字库）...');
      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(processedUrl, 'chi_sim+eng', {
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setOcrProgress(Math.round(10 + m.progress * 88));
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
      const text = result.data.text || '';
      setRawText(text);
      const parsed = parseFreeTextToDrafts(text, toLocalDateKey(), 'ocr');
      applyParsed(parsed);
      if (parsed.length > 0) {
        setMode('text'); // move to editable text + preview so user can fix OCR typos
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
      applyParsed(autoDetectAndParse(content, file.name, toLocalDateKey()));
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

  const addCount = drafts.filter((d) => d.selected && (d.conflictAction ?? (d.matchedQuestId ? 'skip' : 'add')) === 'add').length;
  const updateCount = drafts.filter((d) => d.selected && d.conflictAction === 'update' && d.matchedQuestId).length;
  const skipCount = drafts.length - addCount - updateCount;
  const matchedCount = drafts.filter((d) => Boolean(d.matchedQuestId)).length;
  const actionTotal = addCount + updateCount;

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-3xl border overflow-hidden animate-pop"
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
                拍照 / 截图 / 文本 / .ics / .csv · 增量合并保留原记录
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
        <div className="grid grid-cols-3 gap-1.5 p-3 border-b" style={{ borderColor: 'var(--border)' }}>
          {[
            { id: 'ocr', label: '拍照 / 截图', icon: Camera },
            { id: 'text', label: '粘贴文本解析', icon: Type },
            { id: 'file', label: '.ics / .csv', icon: FileUp },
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
          {mode === 'ocr' && (
            <div className="space-y-3">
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
                    从相册选择课表截图或已拍照片
                  </p>
                </button>
              </div>

              {/* Hidden file inputs: camera forces direct photo capture on Android */}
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
                  <div className="flex justify-between text-xs font-semibold">
                    <span>{ocrStatus}</span>
                    <span>{ocrProgress}%</span>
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
                  📷 <strong>拍照小窍门</strong>：尽量正对课表、光线充足；若拍歪了可点「旋转」后点「重新识别」。大图会自动压缩到清晰范围防止卡顿。
                </div>
                <div>
                  🔒 <strong>首次提示</strong>：中文字库首次需联网缓存，之后可完全离线使用；导入不会覆盖原有打卡与连胜记录。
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
                    applyParsed(parseFreeTextToDrafts(SAMPLE_TEXT, toLocalDateKey(), 'text'));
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
                onClick={() => applyParsed(parseFreeTextToDrafts(rawText, toLocalDateKey(), photoFile ? 'ocr' : 'text'))}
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
                  <strong>安全增量合并</strong>：原有未提及的课表与任务会全部保留；匹配到原课程时，选「更新信息」仅修改时间/教室等元数据，<strong>保留原打卡、连胜、子任务与备注</strong>。
                </div>
              </div>

              <div className="flex items-center justify-between text-xs flex-wrap gap-1.5">
                <span className="font-bold">
                  预览（新增 {addCount} · 更新 {updateCount} · 跳过 {skipCount}）
                </span>
                <div className="flex items-center gap-2 text-[10px] font-semibold">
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
                            conflictAction: d.matchedQuestId ? (d.conflictAction === 'skip' ? 'update' : d.conflictAction || 'update') : 'add',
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
                return (
                  <div
                    key={d.id}
                    className="p-2.5 rounded-xl border space-y-1.5"
                    style={{
                      background: 'var(--bg)',
                      borderColor: isActive ? 'var(--accent)' : 'var(--border)',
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
                      {d.matchedQuestId && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                            d.matchType === 'exact'
                              ? 'bg-amber-500/15 text-amber-600'
                              : 'bg-sky-500/15 text-sky-600'
                          }`}
                        >
                          {d.matchType === 'exact' ? '疑似重复' : '匹配原课程'}
                        </span>
                      )}
                    </div>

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
                      {d.repeatDays && d.repeatDays.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded" style={{ background: 'var(--bg-subtle)' }}>
                          周{d.repeatDays.map((w) => WEEKDAY_SHORT_ZH[w]).join('/')}
                        </span>
                      )}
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
