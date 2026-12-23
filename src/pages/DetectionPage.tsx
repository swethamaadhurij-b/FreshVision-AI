import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileWarning,
  ImagePlus,
  Loader2,
  ScanLine,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { GradCamCanvas } from '../components/GradCamCanvas.tsx';
import { SAMPLE_PRODUCE } from '../data/samples.ts';
import type { InspectionRecord } from '../types.ts';
import { prepareFileForAnalysis, prepareSampleForAnalysis, type PreparedImage } from '../utils/image.ts';

interface DetectionPageProps {
  token: string | null;
  onRecordCreated: (record: InspectionRecord) => void;
  pendingSampleId: string | null;
  onClearPendingSample: () => void;
}

interface BatchResultItem {
  fileName: string;
  previewUrl: string;
  status: 'pending' | 'analyzing' | 'done' | 'error';
  record?: InspectionRecord;
  error?: string;
}

export function DetectionPage({
  token,
  onRecordCreated,
  pendingSampleId,
  onClearPendingSample,
}: DetectionPageProps) {
  const [mode, setMode] = useState<'single' | 'batch'>('single');
  const [dragActive, setDragActive] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedImage, setSelectedImage] = useState<PreparedImage | null>(null);
  const [selectedSource, setSelectedSource] = useState<'upload' | 'sample'>('upload');
  const [activeResult, setActiveResult] = useState<InspectionRecord | null>(null);

  const [batchQueue, setBatchQueue] = useState<Array<{ prepared: PreparedImage }>>([]);
  const [batchResults, setBatchResults] = useState<BatchResultItem[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  const singleInputRef = useRef<HTMLInputElement | null>(null);
  const batchInputRef = useRef<HTMLInputElement | null>(null);

  async function callAnalyzeApi(
    prepared: PreparedImage,
    source: 'upload' | 'sample' | 'batch'
  ): Promise<InspectionRecord> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        imageBase64: prepared.base64Data,
        mimeType: prepared.mimeType,
        fileName: prepared.fileName,
        thumbnailData: prepared.thumbnailData,
        source,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Freshness analysis failed.');
    }
    return data.record as InspectionRecord;
  }

  async function handleRunSingleAnalysis(imgOverride?: PreparedImage, sourceOverride?: 'upload' | 'sample') {
    const img = imgOverride ?? selectedImage;
    const src = sourceOverride ?? selectedSource;
    if (!img) return;

    setAnalyzing(true);
    setError(null);
    setActiveResult(null);
    try {
      const record = await callAnalyzeApi(img, src);
      setActiveResult(record);
      onRecordCreated(record);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect image.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSelectSample(sampleId: string, autoRun = true) {
    const sample = SAMPLE_PRODUCE.find((s) => s.id === sampleId);
    if (!sample) return;
    setMode('single');
    setError(null);
    setPreparing(true);
    try {
      const prepared = await prepareSampleForAnalysis(sample.imageUrl, sample.fileName);
      setSelectedImage(prepared);
      setSelectedSource('sample');
      setActiveResult(null);
      if (autoRun) {
        setPreparing(false);
        await handleRunSingleAnalysis(prepared, 'sample');
        return;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load sample image.');
    } finally {
      setPreparing(false);
    }
  }

  // Trigger sample inspection if launched from Home page
  useEffect(() => {
    if (!pendingSampleId) return;
    const id = pendingSampleId;
    onClearPendingSample();
    void handleSelectSample(id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSampleId]);

  async function handleSingleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await ingestSingleFile(file);
    e.target.value = '';
  }

  async function ingestSingleFile(file: File) {
    setError(null);
    setActiveResult(null);
    setPreparing(true);
    try {
      const prepared = await prepareFileForAnalysis(file);
      setSelectedImage(prepared);
      setSelectedSource('upload');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid image file.');
    } finally {
      setPreparing(false);
    }
  }

  async function handleBatchFilesChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    await ingestBatchFiles(files);
    e.target.value = '';
  }

  async function ingestBatchFiles(files: File[]) {
    setError(null);
    setPreparing(true);
    const errors: string[] = [];
    const preparedList: Array<{ prepared: PreparedImage }> = [];

    for (const file of files.slice(0, 8)) {
      try {
        const prepared = await prepareFileForAnalysis(file);
        preparedList.push({ prepared });
      } catch (err) {
        errors.push(err instanceof Error ? err.message : file.name);
      }
    }

    if (files.length > 8) {
      errors.push('Batch uploads are capped at 8 images per run.');
    }
    if (errors.length > 0) {
      setError(errors.join(' '));
    }

    setBatchQueue((prev) => [...prev, ...preparedList].slice(0, 8));
    setPreparing(false);
  }

  async function handleRunBatch() {
    if (batchQueue.length === 0 || batchRunning) return;
    setBatchRunning(true);
    setError(null);
    const initial: BatchResultItem[] = batchQueue.map((item) => ({
      fileName: item.prepared.fileName,
      previewUrl: item.prepared.previewDataUrl,
      status: 'pending',
    }));
    setBatchResults(initial);

    for (let i = 0; i < batchQueue.length; i++) {
      setBatchResults((prev) =>
        prev.map((row, idx) => (idx === i ? { ...row, status: 'analyzing' } : row))
      );
      try {
        const record = await callAnalyzeApi(batchQueue[i].prepared, 'batch');
        onRecordCreated(record);
        setBatchResults((prev) =>
          prev.map((row, idx) => (idx === i ? { ...row, status: 'done', record } : row))
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to inspect';
        setBatchResults((prev) =>
          prev.map((row, idx) => (idx === i ? { ...row, status: 'error', error: msg } : row))
        );
      }
    }
    setBatchRunning(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length === 0) return;
    if (mode === 'single') {
      void ingestSingleFile(files[0]);
    } else {
      void ingestBatchFiles(files);
    }
  }

  function handleInspectBatchItem(item: BatchResultItem) {
    if (!item.record) return;
    setMode('single');
    setSelectedImage({
      fileName: item.fileName,
      mimeType: 'image/jpeg',
      base64Data: '',
      previewDataUrl: item.previewUrl,
      thumbnailData: item.record.thumbnailData,
    });
    setActiveResult(item.record);
  }

  const verdictColor =
    activeResult?.prediction === 'Fresh'
      ? {
          bg: 'bg-[#F0FDF4]',
          border: 'border-[#BBF7D0]',
          text: 'text-[#14532D]',
          accent: '#15803D',
          Icon: CheckCircle2,
        }
      : activeResult?.prediction === 'Rotten'
        ? {
            bg: 'bg-[#FEF2F2]',
            border: 'border-[#FECACA]',
            text: 'text-[#991B1B]',
            accent: '#DC2626',
            Icon: XCircle,
          }
        : {
            bg: 'bg-[#FFFBEB]',
            border: 'border-[#FDE68A]',
            text: 'text-[#92400E]',
            accent: '#D97706',
            Icon: AlertTriangle,
          };

  return (
    <div className="space-y-6 panel-enter">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#DDE4DE]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111A14]">
            AI Freshness Detection
          </h1>
          <p className="text-sm text-[#4D5E52] mt-1">
            Upload JPG, JPEG, PNG, or WebP produce images for freshness classification and visual
            saliency explanation.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#EFF3EF] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setMode('single');
              setError(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'single'
                ? 'bg-white text-[#111A14] shadow-xs'
                : 'text-[#4D5E52] hover:text-[#111A14]'
            }`}
          >
            Single Image
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('batch');
              setError(null);
            }}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'batch'
                ? 'bg-white text-[#111A14] shadow-xs'
                : 'text-[#4D5E52] hover:text-[#111A14]'
            }`}
          >
            Batch Inspection
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-sm">
          <FileWarning className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {mode === 'single' ? (
        <div className="space-y-6">
          {/* Upload + Sample Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Dropzone */}
            <div className="lg:col-span-7 bg-white border border-[#DDE4DE] rounded-xl p-5 flex flex-col">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={handleDrop}
                className={`flex-1 min-h-[260px] rounded-lg border-2 border-dashed transition-colors flex flex-col items-center justify-center p-6 text-center ${
                  dragActive
                    ? 'border-[#15803D] bg-[#F0FDF4]'
                    : 'border-[#CBD5CC] bg-[#F6F8F6] hover:border-[#15803D]/60'
                }`}
              >
                <input
                  ref={singleInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                  onChange={handleSingleFileChange}
                  className="hidden"
                />

                {selectedImage ? (
                  <div className="w-full space-y-4">
                    <div className="max-h-[240px] mx-auto overflow-hidden rounded-lg border border-[#DDE4DE] bg-white flex items-center justify-center">
                      <img
                        src={selectedImage.previewDataUrl}
                        alt={`Preview of ${selectedImage.fileName}`}
                        referrerPolicy="no-referrer"
                        className="max-h-[240px] w-auto object-contain"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D5E52]">
                      <span className="truncate max-w-[240px] font-medium text-[#111A14]">
                        {selectedImage.fileName}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => singleInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-md border border-[#DDE4DE] bg-white text-[#111A14] hover:bg-[#EFF3EF] font-medium cursor-pointer"
                        >
                          Replace Image
                        </button>
                        <button
                          type="button"
                          disabled={analyzing || preparing || !selectedImage.base64Data}
                          onClick={() => void handleRunSingleAnalysis()}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#15803D] hover:bg-[#14532D] disabled:opacity-55 text-white font-semibold transition-colors cursor-pointer"
                        >
                          {analyzing ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              Analyzing...
                            </>
                          ) : (
                            <>
                              <ScanLine className="w-3.5 h-3.5" />
                              Analyze Freshness
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 max-w-sm">
                    <div className="w-12 h-12 rounded-xl bg-white border border-[#DDE4DE] flex items-center justify-center mx-auto text-[#15803D]">
                      <ImagePlus className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#111A14]">
                        Drop a fruit or vegetable photo here
                      </p>
                      <p className="text-xs text-[#6F8074] mt-1">
                        Supports JPG, JPEG, PNG, and WebP up to 8 MB.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={preparing}
                      onClick={() => singleInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#14532D] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {preparing ? 'Loading...' : 'Choose Image File'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Sample Selector */}
            <div className="lg:col-span-5 bg-white border border-[#DDE4DE] rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[#111A14]">
                  Quick Sample Library
                </h2>
                <p className="text-xs text-[#6F8074] mt-0.5">
                  Click any sample to load and inspect immediately.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
                {SAMPLE_PRODUCE.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={analyzing || preparing}
                    onClick={() => void handleSelectSample(s.id, true)}
                    className="flex items-center gap-2.5 p-2 rounded-lg border border-[#DDE4DE] bg-[#F6F8F6] hover:border-[#15803D] hover:bg-[#F0FDF4]/60 transition-colors text-left disabled:opacity-55 cursor-pointer"
                  >
                    <img
                      src={s.imageUrl}
                      alt={s.title}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-md object-cover shrink-0 border border-[#DDE4DE]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111A14] truncate">{s.title}</p>
                      <p className="text-[11px] text-[#6F8074] truncate">{s.expectedHint}</p>
                    </div>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#6F8074] leading-relaxed pt-1 border-t border-[#DDE4DE]">
                Live preview uses server-side Gemini Vision with spatial attention overlays. The{' '}
                <strong className="text-[#111A14] font-medium">Project Kit</strong> includes the
                local TensorFlow EfficientNet-B0 + OpenCV Grad-CAM source files.
              </p>
            </div>
          </div>

          {/* Loading Skeleton */}
          {analyzing && (
            <div className="bg-white border border-[#DDE4DE] rounded-xl p-6 flex items-center gap-4">
              <Loader2 className="w-6 h-6 text-[#15803D] animate-spin shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#111A14]">
                  Inspecting produce quality and localizing defect regions...
                </p>
                <p className="text-xs text-[#6F8074] mt-0.5">
                  Checking species identity, skin condition, mold indicators, and attention regions.
                </p>
              </div>
            </div>
          )}

          {/* Active Inspection Result */}
          {activeResult && !analyzing && (
            <div className="space-y-6 panel-enter">
              {/* Primary Verdict Card */}
              <div
                className={`rounded-xl border ${verdictColor.border} ${verdictColor.bg} p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center`}
              >
                <div className="lg:col-span-7 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#4D5E52]">
                    <span>{activeResult.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeResult.fileName}</span>
                    {activeResult.syncedToDb && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#15803D]">Saved to SQLite</span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <verdictColor.Icon
                      className="w-7 h-7 shrink-0"
                      style={{ color: verdictColor.accent }}
                    />
                    <h2 className={`font-display text-3xl font-bold ${verdictColor.text}`}>
                      {activeResult.prediction}
                    </h2>
                    <span className="font-display text-2xl font-semibold text-[#111A14]">
                      — {activeResult.produceType}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#2D3A31] pt-1">
                    {activeResult.summary}
                  </p>

                  {activeResult.lowConfidenceWarning && (
                    <div className="inline-flex items-center gap-2 pt-2 text-xs font-medium text-[#92400E]">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>
                        {!activeResult.isProduce
                          ? 'Unknown image detected: this does not appear to be a fruit or vegetable.'
                          : 'Low-confidence warning: lighting, angle, or borderline condition lowered certainty.'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Numeric Readouts */}
                <div className="lg:col-span-5 grid grid-cols-2 gap-4 bg-white/85 rounded-lg border border-[#DDE4DE] p-4">
                  <div className="space-y-1">
                    <p className="text-xs text-[#6F8074]">Confidence</p>
                    <p className="font-mono text-2xl font-semibold text-[#111A14] tabular-nums">
                      {activeResult.confidence.toFixed(1)}%
                    </p>
                    <div className="h-1.5 rounded-full bg-[#EFF3EF] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, activeResult.confidence)}%`,
                          backgroundColor: verdictColor.accent,
                        }}
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-[#6F8074]">Freshness Score</p>
                    <p className="font-mono text-2xl font-semibold text-[#111A14] tabular-nums">
                      {activeResult.freshnessScore}/100
                    </p>
                    <div className="h-1.5 rounded-full bg-[#EFF3EF] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, activeResult.freshnessScore)}%`,
                          backgroundColor:
                            activeResult.freshnessScore >= 65
                              ? '#15803D'
                              : activeResult.freshnessScore >= 35
                                ? '#D97706'
                                : '#DC2626',
                        }}
                      />
                    </div>
                  </div>
                  <div className="col-span-2 pt-2 border-t border-[#DDE4DE] flex items-center justify-between text-xs">
                    <span className="text-[#6F8074]">Estimated Shelf Life</span>
                    <span className="font-medium text-[#111A14]">
                      {activeResult.estimatedShelfLife}
                    </span>
                  </div>
                </div>
              </div>

              {/* Grad-CAM Visual Explainability Card */}
              <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#111A14]">
                      Visual Explainability (Grad-CAM Style Attention Map)
                    </h3>
                    <p className="text-xs text-[#6F8074] mt-0.5">
                      Warm regions indicate the localized mold, bruising, or surface features most
                      influencing the freshness classification.
                    </p>
                  </div>
                </div>
                <GradCamCanvas
                  imageUrl={selectedImage?.previewDataUrl || activeResult.thumbnailData}
                  fileName={activeResult.fileName}
                  prediction={activeResult.prediction}
                  attentionRegions={activeResult.attentionRegions}
                />
              </div>

              {/* Quality Cues & Storage Recommendations */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
                  <h3 className="font-display text-base font-semibold text-[#111A14] pb-2 border-b border-[#DDE4DE]">
                    Surface Quality Indicators
                  </h3>
                  <div className="divide-y divide-[#EFF3EF]">
                    {activeResult.qualityCues.map((cue, idx) => (
                      <div key={idx} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-sm font-medium text-[#111A14]">{cue.feature}</p>
                          <p className="text-xs text-[#4D5E52] leading-relaxed">{cue.observation}</p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap shrink-0 mt-0.5 ${
                            cue.impact === 'positive'
                              ? 'text-[#15803D]'
                              : cue.impact === 'negative'
                                ? 'text-[#DC2626]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {cue.impact === 'positive'
                            ? 'Healthy'
                            : cue.impact === 'negative'
                              ? 'Defect'
                              : 'Caution'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-4">
                  <h3 className="font-display text-base font-semibold text-[#111A14] pb-2 border-b border-[#DDE4DE]">
                    Storage & Safety Recommendations
                  </h3>
                  <ul className="space-y-2.5 text-sm text-[#4D5E52]">
                    {activeResult.storageRecommendations.map((tip, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="font-mono text-xs text-[#15803D] font-semibold mt-0.5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-3 border-t border-[#DDE4DE]">
                    <p className="text-xs font-semibold text-[#111A14]">Food Safety Note</p>
                    <p className="text-xs text-[#4D5E52] leading-relaxed mt-1">
                      {activeResult.safetyAdvice}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Batch Upload Mode */
        <div className="space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`bg-white border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              dragActive ? 'border-[#15803D] bg-[#F0FDF4]' : 'border-[#CBD5CC]'
            }`}
          >
            <input
              ref={batchInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleBatchFilesChange}
              className="hidden"
            />
            <div className="space-y-3 max-w-md mx-auto">
              <Upload className="w-8 h-8 text-[#15803D] mx-auto" />
              <div>
                <p className="text-sm font-semibold text-[#111A14]">
                  Select up to 8 fruit or vegetable images
                </p>
                <p className="text-xs text-[#6F8074] mt-1">
                  Each image is validated, classified, and added to your inspection log.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={preparing || batchRunning}
                  onClick={() => batchInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg border border-[#DDE4DE] bg-white hover:bg-[#EFF3EF] text-xs font-semibold text-[#111A14] cursor-pointer"
                >
                  Add Images
                </button>
                <button
                  type="button"
                  disabled={batchQueue.length === 0 || batchRunning}
                  onClick={() => void handleRunBatch()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#14532D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {batchRunning ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Processing Batch...
                    </>
                  ) : (
                    <>Run Batch Inspection ({batchQueue.length})</>
                  )}
                </button>
                {batchQueue.length > 0 && !batchRunning && (
                  <button
                    type="button"
                    onClick={() => {
                      setBatchQueue([]);
                      setBatchResults([]);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs text-[#6F8074] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          {batchQueue.length > 0 && (
            <div className="bg-white border border-[#DDE4DE] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#DDE4DE] bg-[#F6F8F6] text-xs text-[#4D5E52] font-semibold">
                      <th className="py-3 px-4">Image</th>
                      <th className="py-3 px-4">Produce</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Confidence</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF3EF] text-sm">
                    {batchQueue.map((item, idx) => {
                      const res = batchResults[idx];
                      return (
                        <tr key={`${item.prepared.fileName}-${idx}`} className="hover:bg-[#F6F8F6]/70">
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={item.prepared.previewDataUrl}
                                alt={item.prepared.fileName}
                                className="w-10 h-10 rounded-md object-cover border border-[#DDE4DE] shrink-0"
                              />
                              <span className="text-xs font-medium text-[#111A14] truncate max-w-[180px]">
                                {item.prepared.fileName}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-[#111A14]">
                            {res?.record?.produceType ?? '—'}
                          </td>
                          <td className="py-2.5 px-4 text-xs">
                            {!res || res.status === 'pending' ? (
                              <span className="text-[#6F8074]">Queued</span>
                            ) : res.status === 'analyzing' ? (
                              <span className="inline-flex items-center gap-1.5 text-[#15803D]">
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                Inspecting
                              </span>
                            ) : res.status === 'error' ? (
                              <span className="text-[#DC2626]">{res.error}</span>
                            ) : (
                              <span
                                className={`font-semibold ${
                                  res.record?.prediction === 'Fresh'
                                    ? 'text-[#15803D]'
                                    : res.record?.prediction === 'Rotten'
                                      ? 'text-[#DC2626]'
                                      : 'text-[#B45309]'
                                }`}
                              >
                                {res.record?.prediction}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-right text-[#111A14]">
                            {res?.record ? `${res.record.confidence.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {res?.record ? (
                              <button
                                type="button"
                                onClick={() => handleInspectBatchItem(res)}
                                className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap cursor-pointer"
                              >
                                View Heatmap
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={batchRunning}
                                onClick={() => {
                                  setBatchQueue((prev) => prev.filter((_, i) => i !== idx));
                                  setBatchResults((prev) => prev.filter((_, i) => i !== idx));
                                }}
                                className="text-xs text-[#6F8074] hover:text-[#DC2626] disabled:opacity-40 cursor-pointer"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
