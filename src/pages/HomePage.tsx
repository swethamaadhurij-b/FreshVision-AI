import {
  ArrowRight,
  BarChart3,
  FileDown,
  FolderCode,
  ScanEye,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { HERO_IMAGE, SAMPLE_PRODUCE } from '../data/samples.ts';
import type { AppPage } from '../types.ts';

interface HomePageProps {
  onNavigate: (page: AppPage) => void;
  onInspectSample: (sampleId: string) => void;
  totalInspections: number;
}

const FEATURES = [
  {
    Icon: ScanEye,
    title: 'Visual Saliency Explainability',
    description:
      'Inspect side-by-side original images, heatmaps, and blended overlays highlighting mold patches, dark bruises, and surface defects.',
  },
  {
    Icon: ShieldCheck,
    title: 'Unknown & Low-Confidence Guard',
    description:
      'Detects non-produce uploads and flags ambiguous lighting or framing so questionable photos are never mislabeled silently.',
  },
  {
    Icon: Upload,
    title: 'Single & Batch Inspection',
    description:
      'Upload JPG, PNG, or WebP produce photos individually or in batches, with instant storage guidance tailored to each item.',
  },
  {
    Icon: BarChart3,
    title: 'Dashboard & Freshness Analytics',
    description:
      'Track Fresh versus Rotten ratios, daily trends, and produce-wise quality breakdowns with interactive visual charts.',
  },
  {
    Icon: FileDown,
    title: 'Downloadable PDF & CSV Reports',
    description:
      'Generate structured PDF summaries and CSV spreadsheets containing dates, produce names, freshness outcomes, and confidence scores.',
  },
  {
    Icon: FolderCode,
    title: 'Complete Python & EfficientNet-B0 Kit',
    description:
      'Download the complete Flask, TensorFlow/Keras EfficientNet-B0, OpenCV Grad-CAM, ReportLab, and SQLite source files for local training.',
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Upload or select produce',
    body: 'Choose a JPG, JPEG, PNG, or WebP photo—or test one of five built-in studio samples.',
  },
  {
    num: '02',
    title: 'Identify & classify',
    body: 'The vision pipeline detects the produce item and evaluates Fresh, Rotten, or Unknown status.',
  },
  {
    num: '03',
    title: 'Review visual evidence',
    body: 'Compare the original image against the saliency heatmap and surface quality cues.',
  },
  {
    num: '04',
    title: 'Track & export reports',
    body: 'Save results to your SQLite account history, analyze trends, and export PDF or CSV logs.',
  },
];

export function HomePage({ onNavigate, onInspectSample, totalInspections }: HomePageProps) {
  return (
    <div className="space-y-12 panel-enter">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6 py-2">
          <p className="text-xs font-medium text-[#15803D] tracking-wide">
            Computer Vision Quality Inspection
          </p>
          <h1
            className="font-display text-[#111A14] font-bold tracking-tight leading-[1.08]"
            style={{ fontSize: 'clamp(2.1rem, 3.8vw, 3.35rem)', textWrap: 'balance' }}
          >
            Detect fruit and vegetable freshness with visual clarity.
          </h1>
          <p className="text-[15.5px] leading-[1.65] text-[#4D5E52] max-w-xl">
            FreshVision AI classifies produce as Fresh or Rotten, surfaces calibrated confidence
            scores, highlights defect regions on interactive heatmaps, and provides practical
            storage guidance alongside exportable PDF and CSV reports.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('detect')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#15803D] hover:bg-[#14532D] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              Upload & Inspect Image
            </button>
            <button
              type="button"
              onClick={() => onNavigate('kit')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white border border-[#DDE4DE] hover:bg-[#EFF3EF] text-[#111A14] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Python Kit
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6F8074] pt-2">
            <span>JPG / PNG / WebP</span>
            <span aria-hidden="true">·</span>
            <span>Batch Upload</span>
            <span aria-hidden="true">·</span>
            <span>Heatmap Explainability</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {totalInspections} {totalInspections === 1 ? 'inspection' : 'inspections'} logged
            </span>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-[#DDE4DE] bg-white">
            <img
              src={HERO_IMAGE}
              alt="Fresh green apples, vine tomatoes, oranges, broccoli, and spinach arranged on a bright laboratory surface"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Quick Test Samples Row */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2 pb-2 border-b border-[#DDE4DE]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#111A14]">
              Try With Built-In Samples
            </h2>
            <p className="text-sm text-[#4D5E52] mt-0.5">
              Select any studio sample below to run an immediate live inspection and heatmap check.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('detect')}
            className="text-xs font-semibold text-[#15803D] hover:underline whitespace-nowrap cursor-pointer"
          >
            Open Detection Workspace
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {SAMPLE_PRODUCE.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onInspectSample(sample.id)}
              className="group text-left bg-white border border-[#DDE4DE] rounded-xl overflow-hidden hover:border-[#15803D] transition-colors cursor-pointer"
            >
              <div className="aspect-[4/3] bg-[#EFF3EF] overflow-hidden">
                <img
                  src={sample.imageUrl}
                  alt={sample.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
              </div>
              <div className="p-3">
                <p className="text-sm font-semibold text-[#111A14] truncate">{sample.title}</p>
                <p className="text-xs text-[#6F8074] mt-0.5">{sample.expectedHint}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="space-y-5">
        <div className="pb-2 border-b border-[#DDE4DE]">
          <h2 className="font-display text-xl font-semibold text-[#111A14]">How It Works</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {STEPS.map((step) => (
            <div key={step.num} className="space-y-2">
              <span className="font-mono text-sm font-semibold text-[#15803D] tabular-nums">
                {step.num}.
              </span>
              <h3 className="font-display text-base font-semibold text-[#111A14]">{step.title}</h3>
              <p className="text-sm leading-relaxed text-[#4D5E52]">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Key Features */}
      <section className="space-y-5">
        <div className="pb-2 border-b border-[#DDE4DE]">
          <h2 className="font-display text-xl font-semibold text-[#111A14]">Core Capabilities</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map(({ Icon, title, description }) => (
            <div
              key={title}
              className="bg-white border border-[#DDE4DE] rounded-xl p-5 space-y-2.5"
            >
              <div className="w-9 h-9 rounded-lg bg-[#F0FDF4] border border-[#DCFCE7] flex items-center justify-center text-[#15803D]">
                <Icon className="w-4 h-4" />
              </div>
              <h3 className="font-display text-[15.5px] font-semibold text-[#111A14]">{title}</h3>
              <p className="text-sm leading-relaxed text-[#4D5E52]">{description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
