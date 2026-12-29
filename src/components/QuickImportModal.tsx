import { useRef, useState } from 'react';
import { Camera, Check, FileUp, Sparkles, Type, X } from 'lucide-react';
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

/** Preprocess course schedule image on Canvas for higher OCR legibility */
async function preprocessImageForOcr(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = img.width < 1200 ? Math.min(2, 1400 / Math.max(img.width, 1)) : 1;
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        reject(new Error('无法创建画布预处理图片'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      const d = imageData.data;
      // Grayscale + mild contrast boost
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

  const imgInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const applyParsed = (items: ImportDraftItem[]) => {
    const marked = markDuplicates(items, quests);
    setDrafts(marked);
    if (marked.length === 0) {
      showToast('暂未解析出有效条目', '可手动微调文本格式后再试', 'warn');
    }
  };

  const handleImagePick = async (file: File) => {
    setOcrLoading(true);
    setOcrProgress(5);
    setOcrStatus('正在优化图片对比度...');
    try {
      const processedUrl = await preprocessImageForOcr(file);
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
                ? '正在识别截图文字...'
                : m.status === 'loading language traineddata'
                  ? '正在加载中英文字库...'
                  : '正在准备识别引擎...';
            setOcrStatus(label);
          }
        },
      });
      const text = result.data.text || '';
      setRawText(text);
      setMode('text'); // move to editable text + preview so user can fix OCR typos
      applyParsed(parseFreeTextToDrafts(text, toLocalDateKey(), 'ocr'));
      showToast('截图识别完成', '请核对下方预览清单后一键入库', 'loot');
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

  const selectedCount = drafts.filter((d) => d.selected).length;

  const handleConfirmImport = () => {
    const count = importDrafts(drafts);
    if (count > 0) {
      setDrafts([]);
      setRawText('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm" onClick={onClose}>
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
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>课表截图 / 文本 / .ics / .csv 全程本地解析</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full" style={{ background: 'var(--bg-subtle)' }}>
            <X size={16} />
          </button>
        </div>

        {/* Mode tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-3 border-b" style={{ borderColor: 'var(--border)' }}>
          {[
            { id: 'ocr', label: '课表截图 OCR', icon: Camera },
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
              <div
                onClick={() => !ocrLoading && imgInputRef.current?.click()}
                className="border-2 border-dashed rounded-2xl p-6 text-center space-y-2 cursor-pointer"
                style={{ borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}
              >
                <Camera size={28} className="mx-auto" style={{ color: 'var(--accent)' }} />
                <div className="font-bold text-sm">选择课表 / 待办截图</div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  支持相册选图或拍照。自动进行对比度增强与本地中英文 OCR 识别（首次需联网下载字库，之后离线可用）。
                </p>
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImagePick(f);
                    e.target.value = '';
                  }}
                />
              </div>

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

              <div className="text-[11px] p-2.5 rounded-xl leading-relaxed" style={{ background: 'var(--bg)', color: 'var(--text-muted)' }}>
                💡 <strong>小窍门</strong>：彩色密集课表如果个别格子识别有误，可在识别后直接微调文字，或先用手机自带识图/Antigravity 整理成每行一条再粘贴到「粘贴文本解析」。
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
                onClick={() => applyParsed(parseFreeTextToDrafts(rawText, toLocalDateKey(), 'text'))}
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
                    if (f) handleFilePick(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </div>
          )}

          {/* Editable preview list */}
          {drafts.length > 0 && (
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">预览确认（{selectedCount}/{drafts.length} 已选）</span>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = selectedCount === drafts.length;
                    setDrafts((prev) => prev.map((d) => ({ ...d, selected: !allSelected })));
                  }}
                  className="text-[11px] font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  {selectedCount === drafts.length ? '全部取消' : '全选'}
                </button>
              </div>

              {drafts.map((d) => (
                <div
                  key={d.id}
                  className="p-2.5 rounded-xl border space-y-1.5"
                  style={{
                    background: 'var(--bg)',
                    borderColor: d.selected ? 'var(--accent)' : 'var(--border)',
                    opacity: d.selected ? 1 : 0.6,
                  }}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateDraft(d.id, { selected: !d.selected })}
                      className="w-5 h-5 rounded-md border flex items-center justify-center shrink-0"
                      style={{
                        background: d.selected ? 'var(--accent)' : 'transparent',
                        borderColor: d.selected ? 'var(--accent)' : 'var(--border)',
                        color: '#fff',
                      }}
                    >
                      {d.selected && <Check size={12} strokeWidth={3} />}
                    </button>
                    <input
                      type="text"
                      value={d.title}
                      onChange={(e) => updateDraft(d.id, { title: e.target.value })}
                      className="flex-1 min-w-0 text-xs font-bold bg-transparent outline-none"
                      style={{ color: 'var(--text)' }}
                    />
                    {d.isDuplicate && (
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 shrink-0">
                        疑似重复
                      </span>
                    )}
                  </div>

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
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        {drafts.length > 0 && (
          <div className="p-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleConfirmImport}
              className="btn-accent w-full py-2.5 font-bold text-sm disabled:opacity-40"
            >
              确认导入 {selectedCount} 条到控制台
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
