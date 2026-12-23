export type FreshnessStatus = 'Fresh' | 'Rotten' | 'Unknown';

export interface AttentionRegion {
  ymin: number; // 0..1000
  xmin: number; // 0..1000
  ymax: number; // 0..1000
  xmax: number; // 0..1000
  weight: number; // 0..1
  label: string;
  severity: 'fresh' | 'defect' | 'mold';
}

export interface QualityCue {
  feature: string;
  observation: string;
  impact: 'positive' | 'warning' | 'negative';
}

export interface InspectionAnalysis {
  isProduce: boolean;
  produceType: string;
  category: 'Fruit' | 'Vegetable' | 'Unknown';
  prediction: FreshnessStatus;
  confidence: number; // 0..100
  freshnessScore: number; // 0..100
  lowConfidenceWarning: boolean;
  summary: string;
  qualityCues: QualityCue[];
  estimatedShelfLife: string;
  storageRecommendations: string[];
  safetyAdvice: string;
  attentionRegions: AttentionRegion[];
}

export interface InspectionRecord extends InspectionAnalysis {
  id: string;
  userId: string | null;
  fileName: string;
  thumbnailData: string; // small resized data URL or sample path
  source: 'upload' | 'sample' | 'batch';
  createdAt: string; // ISO string
  syncedToDb: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export type AppPage =
  | 'home'
  | 'detect'
  | 'dashboard'
  | 'history'
  | 'analytics'
  | 'reports'
  | 'kit'
  | 'auth';
