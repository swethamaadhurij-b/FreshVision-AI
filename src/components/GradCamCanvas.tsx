import { useEffect, useRef, useState } from 'react';
import { Download, Eye, Layers, ScanEye } from 'lucide-react';
import type { AttentionRegion, FreshnessStatus } from '../types.ts';

type ColormapName = 'jet' | 'inferno' | 'turbo' | 'forest';
type ViewMode = 'side-by-side' | 'overlay' | 'original';

interface GradCamCanvasProps {
  imageUrl: string;
  fileName: string;
  prediction: FreshnessStatus;
  attentionRegions: AttentionRegion[];
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function sampleColormap(t: number, cmap: ColormapName): [number, number, number] {
  const x = clamp01(t);
  if (cmap === 'jet') {
    const r = clamp01(1.5 - Math.abs(4 * x - 3));
    const g = clamp01(1.5 - Math.abs(4 * x - 2));
    const b = clamp01(1.5 - Math.abs(4 * x - 1));
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }
  if (cmap === 'inferno') {
    if (x < 0.33) {
      const k = x / 0.33;
      return [Math.round(20 + 115 * k), Math.round(11 + 25 * k), Math.round(52 + 80 * k)];
    }
    if (x < 0.66) {
      const k = (x - 0.33) / 0.33;
      return [Math.round(135 + 100 * k), Math.round(36 + 75 * k), Math.round(132 - 80 * k)];
    }
    const k = (x - 0.66) / 0.34;
    return [Math.round(235 + 20 * k), Math.round(111 + 135 * k), Math.round(52 + 125 * k)];
  }
  if (cmap === 'forest') {
    if (x < 0.5) {
      const k = x / 0.5;
      return [Math.round(22 + 200 * k), Math.round(163 - 30 * k), Math.round(74 - 55 * k)];
    }
    const k = (x - 0.5) / 0.5;
    return [Math.round(222 + 10 * k), Math.round(133 - 95 * k), Math.round(19 + 18 * k)];
  }
  // Turbo-inspired
  const r = clamp01(0.1357 + x * (4.615 + x * (-42.66 + x * (132.13 + x * (-152.94 + 59.28 * x)))));
  const g = clamp01(0.0914 + x * (2.194 + x * (4.842 + x * (-14.18 + x * (4.277 + 2.829 * x)))));
  const b = clamp01(0.1066 + x * (12.64 + x * (-60.58 + x * (110.36 + x * (-89.9 + 27.34 * x)))));
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function buildHeatmapBuffer(
  width: number,
  height: number,
  regions: AttentionRegion[],
  prediction: FreshnessStatus,
  colormap: ColormapName,
  alphaMode: 'solid' | 'weighted'
): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const imgData = ctx.createImageData(width, height);
  const data = imgData.data;

  // Fallback centered soft lobe when no explicit regions exist
  const effectiveRegions: AttentionRegion[] =
    regions.length > 0
      ? regions
      : [
          {
            ymin: 220,
            xmin: 220,
            ymax: 780,
            xmax: 780,
            weight: prediction === 'Unknown' ? 0.35 : 0.65,
            label: 'Primary subject',
            severity: prediction === 'Rotten' ? 'defect' : 'fresh',
          },
        ];

  const lobes = effectiveRegions.map((reg) => {
    const cx = ((reg.xmin + reg.xmax) / 2000) * width;
    const cy = ((reg.ymin + reg.ymax) / 2000) * height;
    const rx = Math.max(width * 0.08, ((reg.xmax - reg.xmin) / 2000) * width * 0.92);
    const ry = Math.max(height * 0.08, ((reg.ymax - reg.ymin) / 2000) * height * 0.92);
    const weightBoost =
      reg.severity === 'mold' ? 1.0 : reg.severity === 'defect' ? 0.94 : 0.72;
    return {
      cx,
      cy,
      invRx2: 1 / (rx * rx),
      invRy2: 1 / (ry * ry),
      amp: clamp01(reg.weight) * weightBoost,
    };
  });

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let activation = 0;
      for (let i = 0; i < lobes.length; i++) {
        const l = lobes[i];
        const dx = x - l.cx;
        const dy = y - l.cy;
        const d2 = dx * dx * l.invRx2 + dy * dy * l.invRy2;
        if (d2 < 6.2) {
          const val = l.amp * Math.exp(-d2 * 0.95);
          if (val > activation) activation = val + (activation * 0.12);
          else activation += val * 0.22;
        }
      }
      const normalized = clamp01(activation);
      const [r, g, b] = sampleColormap(normalized, colormap);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      if (alphaMode === 'solid') {
        data[idx + 3] = 255;
      } else {
        // Smooth transparency fade below 0.12 so original image stays crisp outside focal areas
        const alpha = normalized < 0.08 ? 0 : clamp01((normalized - 0.08) / 0.65);
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return off;
}

export function GradCamCanvas({
  imageUrl,
  fileName,
  prediction,
  attentionRegions,
}: GradCamCanvasProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('side-by-side');
  const [colormap, setColormap] = useState<ColormapName>('jet');
  const [opacity, setOpacity] = useState<number>(62);
  const [showBoxes, setShowBoxes] = useState<boolean>(false);
  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);

  const heatmapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (active) setLoadedImg(img);
    };
    img.src = imageUrl;
    return () => {
      active = false;
    };
  }, [imageUrl]);

  useEffect(() => {
    if (!loadedImg) return;
    const maxW = 560;
    const scale = Math.min(1, maxW / Math.max(loadedImg.width, 1));
    const w = Math.max(120, Math.round(loadedImg.width * scale));
    const h = Math.max(90, Math.round(loadedImg.height * scale));

    // Render standalone heatmap canvas
    if (heatmapCanvasRef.current) {
      const c = heatmapCanvasRef.current;
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        const buf = buildHeatmapBuffer(w, h, attentionRegions, prediction, colormap, 'solid');
        ctx.drawImage(buf, 0, 0, w, h);
      }
    }

    // Render overlay canvas
    if (overlayCanvasRef.current) {
      const c = overlayCanvasRef.current;
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(loadedImg, 0, 0, w, h);

        const heatBuf = buildHeatmapBuffer(
          w,
          h,
          attentionRegions,
          prediction,
          colormap,
          'weighted'
        );
        ctx.save();
        ctx.globalAlpha = opacity / 100;
        ctx.drawImage(heatBuf, 0, 0, w, h);
        ctx.restore();

        if (showBoxes && attentionRegions.length > 0) {
          ctx.save();
          ctx.lineWidth = Math.max(1.5, Math.round(w / 280));
          ctx.font = `600 ${Math.max(11, Math.round(w / 40))}px "Plus Jakarta Sans", sans-serif`;
          attentionRegions.forEach((reg) => {
            const x = (reg.xmin / 1000) * w;
            const y = (reg.ymin / 1000) * h;
            const bw = ((reg.xmax - reg.xmin) / 1000) * w;
            const bh = ((reg.ymax - reg.ymin) / 1000) * h;
            const strokeColor =
              reg.severity === 'mold'
                ? '#DC2626'
                : reg.severity === 'defect'
                  ? '#EA580C'
                  : '#16A34A';
            ctx.strokeStyle = strokeColor;
            ctx.strokeRect(x, y, bw, bh);

            const label = `${reg.label}`;
            const textW = ctx.measureText(label).width + 10;
            const tagY = y > 22 ? y - 20 : y + 2;
            ctx.fillStyle = strokeColor;
            ctx.fillRect(x, tagY, Math.min(textW, w - x), 18);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(label, x + 5, tagY + 13);
          });
          ctx.restore();
        }
      }
    }
  }, [loadedImg, attentionRegions, prediction, colormap, opacity, showBoxes, viewMode]);

  function handleDownloadComparison() {
    if (!loadedImg) return;
    const w = 480;
    const h = Math.round((loadedImg.height / Math.max(loadedImg.width, 1)) * w);
    const pad = 20;
    const header = 42;
    const out = document.createElement('canvas');
    out.width = w * 3 + pad * 4;
    out.height = h + header + pad * 2;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.fillStyle = '#111A14';
    ctx.font = '600 15px "Outfit", sans-serif';
    ctx.fillText('Original Input', pad, 30);
    ctx.fillText(`Saliency Heatmap (${colormap})`, w + pad * 2, 30);
    ctx.fillText(`Overlay (${opacity}%)`, w * 2 + pad * 3, 30);

    ctx.drawImage(loadedImg, pad, header, w, h);

    const solidHeat = buildHeatmapBuffer(w, h, attentionRegions, prediction, colormap, 'solid');
    ctx.drawImage(solidHeat, w + pad * 2, header, w, h);

    ctx.drawImage(loadedImg, w * 2 + pad * 3, header, w, h);
    const weightedHeat = buildHeatmapBuffer(w, h, attentionRegions, prediction, colormap, 'weighted');
    ctx.save();
    ctx.globalAlpha = opacity / 100;
    ctx.drawImage(weightedHeat, w * 2 + pad * 3, header, w, h);
    ctx.restore();

    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `gradcam_${fileName.replace(/\.[^.]+$/, '')}.png`;
    a.click();
  }

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DDE4DE]">
        <div className="flex items-center gap-1 p-1 bg-[#EFF3EF] rounded-lg">
          {(
            [
              { id: 'side-by-side', label: 'Side by Side', Icon: Layers },
              { id: 'overlay', label: 'Overlay', Icon: ScanEye },
              { id: 'original', label: 'Original', Icon: Eye },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === id
                  ? 'bg-white text-[#111A14] shadow-xs'
                  : 'text-[#4D5E52] hover:text-[#111A14]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-[#4D5E52]">
            <label htmlFor="cmap-select" className="whitespace-nowrap">
              Palette
            </label>
            <select
              id="cmap-select"
              value={colormap}
              onChange={(e) => setColormap(e.target.value as ColormapName)}
              className="bg-white border border-[#DDE4DE] rounded-md px-2.5 py-1.5 text-xs font-medium text-[#111A14] cursor-pointer"
            >
              <option value="jet">Jet (Grad-CAM)</option>
              <option value="turbo">Turbo</option>
              <option value="inferno">Inferno</option>
              <option value="forest">Forest</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowBoxes((v) => !v)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showBoxes
                ? 'bg-[#0E3D22] text-white border-[#0E3D22]'
                : 'bg-white text-[#4D5E52] border-[#DDE4DE] hover:text-[#111A14]'
            }`}
          >
            {showBoxes ? 'Hide Regions' : 'Show Regions'}
          </button>

          <button
            type="button"
            onClick={handleDownloadComparison}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-[#DDE4DE] bg-white text-[#111A14] hover:bg-[#EFF3EF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Save Visual
          </button>
        </div>
      </div>

      {/* Opacity Slider */}
      {viewMode !== 'original' && (
        <div className="flex items-center gap-4 text-xs text-[#4D5E52]">
          <label htmlFor="heat-opacity" className="whitespace-nowrap font-medium">
            Heatmap Intensity
          </label>
          <input
            id="heat-opacity"
            type="range"
            min={20}
            max={95}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="flex-1 max-w-xs accent-[#15803D] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-[#111A14] w-9 text-right">{opacity}%</span>
          <div className="hidden sm:flex items-center gap-2 ml-auto">
            <span className="text-[11px] text-[#6F8074]">Low</span>
            <div
              className="w-24 h-2.5 rounded-sm border border-[#DDE4DE]"
              style={{
                background:
                  colormap === 'jet'
                    ? 'linear-gradient(90deg, #00007F, #0000FF, #00FFFF, #FFFF00, #FF0000)'
                    : colormap === 'inferno'
                      ? 'linear-gradient(90deg, #140B34, #872484, #EB6F34, #FFF6B1)'
                      : colormap === 'forest'
                        ? 'linear-gradient(90deg, #16A34A, #DE8513, #E82625)'
                        : 'linear-gradient(90deg, #30123B, #28BBEC, #A2FC3C, #FB8022, #7A0403)',
              }}
            />
            <span className="text-[11px] text-[#6F8074]">High</span>
          </div>
        </div>
      )}

      {/* Visualization Panels */}
      {viewMode === 'side-by-side' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <div className="overflow-hidden rounded-lg border border-[#DDE4DE] bg-[#EFF3EF] aspect-[4/3] flex items-center justify-center">
              <img
                src={imageUrl}
                alt={`Original image of ${fileName}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <p className="text-xs text-[#4D5E52] font-medium">Original Image</p>
          </div>
          <div className="space-y-1.5">
            <div className="overflow-hidden rounded-lg border border-[#DDE4DE] bg-[#111A14] aspect-[4/3] flex items-center justify-center">
              <canvas
                ref={heatmapCanvasRef}
                className="w-full h-full object-cover"
                aria-label="Generated Grad-CAM style saliency heatmap"
              />
            </div>
            <p className="text-xs text-[#4D5E52] font-medium">Activation Heatmap</p>
          </div>
          <div className="space-y-1.5">
            <div className="overflow-hidden rounded-lg border border-[#DDE4DE] bg-[#EFF3EF] aspect-[4/3] flex items-center justify-center">
              <canvas
                ref={overlayCanvasRef}
                className="w-full h-full object-cover"
                aria-label="Overlay of saliency heatmap on uploaded image"
              />
            </div>
            <p className="text-xs text-[#4D5E52] font-medium">Blended Explanation Overlay</p>
          </div>
        </div>
      )}

      {viewMode === 'overlay' && (
        <div className="overflow-hidden rounded-lg border border-[#DDE4DE] bg-[#EFF3EF] max-w-2xl mx-auto">
          <canvas
            ref={overlayCanvasRef}
            className="w-full h-auto block"
            aria-label="Blended visual attention overlay"
          />
        </div>
      )}

      {viewMode === 'original' && (
        <div className="overflow-hidden rounded-lg border border-[#DDE4DE] bg-[#EFF3EF] max-w-2xl mx-auto">
          <img
            src={imageUrl}
            alt={`Original produce image ${fileName}`}
            referrerPolicy="no-referrer"
            className="w-full h-auto block"
          />
        </div>
      )}

      {/* Region Breakdown List */}
      {attentionRegions.length > 0 && (
        <div className="pt-2">
          <p className="text-xs font-medium text-[#4D5E52] mb-2">
            Highlighted Focal Regions ({attentionRegions.length})
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {attentionRegions.map((reg, idx) => (
              <div
                key={`${reg.label}-${idx}`}
                className="flex items-start justify-between gap-2 px-3 py-2 rounded-lg border border-[#DDE4DE] bg-[#F6F8F6] text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[#111A14] truncate">{reg.label}</p>
                  <p className="text-[#6F8074] capitalize mt-0.5">{reg.severity} indicator</p>
                </div>
                <span className="font-mono tabular-nums text-[#111A14] shrink-0">
                  {Math.round(reg.weight * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
