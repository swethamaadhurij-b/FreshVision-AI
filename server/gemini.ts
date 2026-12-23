import { GoogleGenAI } from '@google/genai';
import type { AttentionRegion, InspectionAnalysis, QualityCue } from '../src/types.ts';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    isProduce: {
      type: 'boolean',
      description: 'True only if the image clearly depicts a real fruit or vegetable.',
    },
    produceType: {
      type: 'string',
      description:
        'Specific common name of the fruit or vegetable (e.g., Apple, Banana, Tomato, Orange, Strawberry, Potato, Broccoli). Use "Unknown Item" if not produce.',
    },
    category: {
      type: 'string',
      enum: ['Fruit', 'Vegetable', 'Unknown'],
    },
    prediction: {
      type: 'string',
      enum: ['Fresh', 'Rotten', 'Unknown'],
      description:
        'Classify strictly as Fresh, Rotten (showing spoilage, decay, heavy bruising, rot, or mold), or Unknown (if non-produce or too blurry to assess).',
    },
    confidence: {
      type: 'number',
      description: 'Model confidence percentage between 0 and 100.',
    },
    freshnessScore: {
      type: 'number',
      description: 'Visual freshness score from 0 (severely rotten) to 100 (peak fresh).',
    },
    lowConfidenceWarning: {
      type: 'boolean',
      description:
        'True if lighting, angle, partial occlusion, borderline ripeness, or image quality lowers certainty.',
    },
    summary: {
      type: 'string',
      description: 'Concise 1-2 sentence objective summary of visible surface condition.',
    },
    qualityCues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          feature: { type: 'string' },
          observation: { type: 'string' },
          impact: { type: 'string', enum: ['positive', 'warning', 'negative'] },
        },
        required: ['feature', 'observation', 'impact'],
      },
    },
    estimatedShelfLife: {
      type: 'string',
      description: 'Realistic remaining shelf life estimate, or "0 days — discard" if rotten.',
    },
    storageRecommendations: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 4 actionable storage or handling recommendations tailored to this item.',
    },
    safetyAdvice: {
      type: 'string',
      description: 'Concise food-safety recommendation for consumption or disposal.',
    },
    attentionRegions: {
      type: 'array',
      description:
        '2 to 5 normalized spatial regions [0..1000] identifying the exact areas driving the freshness verdict (mold spots, dark bruises, split skin, or healthy glossy surface regions).',
      items: {
        type: 'object',
        properties: {
          ymin: { type: 'number' },
          xmin: { type: 'number' },
          ymax: { type: 'number' },
          xmax: { type: 'number' },
          weight: { type: 'number' },
          label: { type: 'string' },
          severity: { type: 'string', enum: ['fresh', 'defect', 'mold'] },
        },
        required: ['ymin', 'xmin', 'ymax', 'xmax', 'weight', 'label', 'severity'],
      },
    },
  },
  required: [
    'isProduce',
    'produceType',
    'category',
    'prediction',
    'confidence',
    'freshnessScore',
    'lowConfidenceWarning',
    'summary',
    'qualityCues',
    'estimatedShelfLife',
    'storageRecommendations',
    'safetyAdvice',
    'attentionRegions',
  ],
};

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function normalizeAnalysis(raw: Record<string, unknown>): InspectionAnalysis {
  const isProduce = Boolean(raw.isProduce);
  const confidence = Math.round(clamp(raw.confidence, 0, 100, isProduce ? 70 : 25) * 10) / 10;
  const freshnessScore = Math.round(clamp(raw.freshnessScore, 0, 100, isProduce ? 50 : 0));

  let prediction: 'Fresh' | 'Rotten' | 'Unknown' = 'Unknown';
  if (isProduce && (raw.prediction === 'Fresh' || raw.prediction === 'Rotten')) {
    prediction = raw.prediction;
  }

  let category: 'Fruit' | 'Vegetable' | 'Unknown' = 'Unknown';
  if (isProduce && (raw.category === 'Fruit' || raw.category === 'Vegetable')) {
    category = raw.category;
  }

  const qualityCues: QualityCue[] = Array.isArray(raw.qualityCues)
    ? raw.qualityCues.slice(0, 6).map((c) => {
        const item = c as Record<string, unknown>;
        return {
          feature: String(item.feature || 'Surface Check').slice(0, 60),
          observation: String(item.observation || '').slice(0, 220),
          impact:
            item.impact === 'positive' || item.impact === 'warning' || item.impact === 'negative'
              ? item.impact
              : 'warning',
        };
      })
    : [];

  const attentionRegions: AttentionRegion[] = Array.isArray(raw.attentionRegions)
    ? raw.attentionRegions.slice(0, 6).map((r) => {
        const reg = r as Record<string, unknown>;
        const ymin = clamp(reg.ymin, 0, 980, 250);
        const xmin = clamp(reg.xmin, 0, 980, 250);
        const ymax = clamp(reg.ymax, ymin + 20, 1000, 750);
        const xmax = clamp(reg.xmax, xmin + 20, 1000, 750);
        return {
          ymin,
          xmin,
          ymax,
          xmax,
          weight: clamp(reg.weight, 0.1, 1, 0.7),
          label: String(reg.label || 'Focus region').slice(0, 60),
          severity:
            reg.severity === 'mold' || reg.severity === 'defect' || reg.severity === 'fresh'
              ? reg.severity
              : prediction === 'Rotten'
                ? 'defect'
                : 'fresh',
        };
      })
    : [];

  const storageRecommendations = Array.isArray(raw.storageRecommendations)
    ? raw.storageRecommendations.slice(0, 5).map((s) => String(s).slice(0, 220))
    : [];

  return {
    isProduce,
    produceType: String(raw.produceType || (isProduce ? 'Produce' : 'Unknown Item')).slice(0, 80),
    category,
    prediction,
    confidence,
    freshnessScore,
    lowConfidenceWarning: Boolean(raw.lowConfidenceWarning) || confidence < 75 || !isProduce,
    summary: String(raw.summary || 'Unable to generate summary.').slice(0, 500),
    qualityCues,
    estimatedShelfLife: String(raw.estimatedShelfLife || 'Unknown').slice(0, 120),
    storageRecommendations,
    safetyAdvice: String(raw.safetyAdvice || 'Inspect visually before consumption.').slice(0, 300),
    attentionRegions,
  };
}

export async function analyzeProduceImage(
  imageBase64: string,
  mimeType: string
): Promise<InspectionAnalysis> {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error('Unsupported image format. Please upload JPG, JPEG, PNG, or WebP.');
  }

  const ai = getGeminiClient();

  const prompt = [
    'You are FreshVision AI, a rigorous food-quality computer vision inspector.',
    'Carefully examine the uploaded image and classify:',
    '1. Whether it actually depicts a fruit or vegetable (isProduce). If it is a non-produce object (person, electronics, bottle, document, landscape, etc.) or too blurry, set isProduce=false, prediction="Unknown", category="Unknown", produceType="Unknown Item".',
    '2. Identify the exact fruit or vegetable name (produceType) and category ("Fruit" or "Vegetable").',
    '3. Classify freshness strictly into "Fresh" or "Rotten". Any visible mold, fuzzy fungal growth, sunken dark rotting lesions, oozing/liquefied decay, split black rotting peel, or widespread enzymatic browning indicates "Rotten".',
    '4. Provide calibrated confidence (0-100) and freshnessScore (0-100). Flag lowConfidenceWarning=true if confidence < 75 or image lighting/framing is ambiguous.',
    '5. Provide 3-4 concise qualityCues examining skin integrity, color vibrancy, surface blemishes/mold, and structural firmness cues.',
    '6. Provide realistic estimatedShelfLife, 3-4 tailored storageRecommendations, and concise safetyAdvice.',
    '7. Provide 2-5 tightly localized attentionRegions on a 0-1000 normalized coordinate grid (ymin, xmin, ymax, xmax) pinpointing the exact image areas driving your classification (for Rotten items, tightly enclose mold patches, bruises, splits, and decay lesions with severity "mold" or "defect" and weight 0.75-1.0; for Fresh items, enclose clean healthy peel/flesh zones with severity "fresh" and weight 0.5-0.85).',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'Return only valid structured JSON matching the provided schema. Be accurate, conservative with food safety, and precise with spatial bounding coordinates.',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: imageBase64,
      },
      {
        type: 'text',
        text: prompt,
      },
    ],
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ANALYSIS_SCHEMA,
    },
    store: false,
  });

  const outputText = interaction.output_text?.trim();
  if (!outputText) {
    throw new Error('Empty response received from vision analysis model.');
  }

  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(outputText) as Record<string, unknown>;
  } catch {
    throw new Error('Vision model returned malformed JSON output.');
  }

  return normalizeAnalysis(parsed);
}
