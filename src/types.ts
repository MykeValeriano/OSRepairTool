export type PartitionTarget = 'ventoy' | 'ai_data';

export type ComponentCategory = 'iso' | 'runtime' | 'model';

export interface KitComponent {
  id: string;
  name: string;
  shortLabel: string;
  category: ComponentCategory;
  target: PartitionTarget;
  destPath: string;
  sizeGB: number;
  required?: boolean;
  defaultEnabled: boolean;
  minDriveGB?: number;
  minRamMB?: number;
  recommendedFor?: string;
  description: string;
  sourceLabel: string;
  sourceUrl: string;
  notes?: string;
}

export interface ChecklistItem {
  id: string;
  phase: 1 | 2 | 3 | 4 | 5;
  title: string;
  detail: string;
  destination?: string;
  sizeLabel?: string;
  url?: string;
  urlLabel?: string;
  requiresComponentId?: string;
}

export interface KbDocument {
  id: string;
  filename: string;
  title: string;
  summary: string;
  content: string;
  isCustom?: boolean;
}

export interface ScriptConfig {
  volumeLabel: string;
  serverPort: number;
  contextSize: 8192 | 16384 | 32768;
  gpuMode: 'disable' | 'auto';
  temperature: number;
  topP: number;
  repeatPenalty: number;
  flashAttn: boolean;
  kvCacheQuant: 'f16' | 'q8_0' | 'q4_0';
  threads: 'auto' | number;
  reasoningMode: 'concise' | 'structured';
  autoContextTrim: boolean;
  ramTierLargeMB: number;
  ramTierMediumMB: number;
  maxToolOutputChars: number;
  partitionStyle: 'GPT' | 'MBR';
}

export interface PartitionMath {
  nominalGB: number;
  usableGB: number;
  ventoyFilesGB: number;
  ventoyPartitionGB: number;
  ventoyHeadroomGB: number;
  aiDataFilesGB: number;
  aiDataPartitionGB: number;
  aiDataPreserveMB: number;
  aiDataFreeBackupGB: number;
  overflow: boolean;
  overflowGB: number;
}

export type ActiveSection = 'planner' | 'checklist' | 'scripts' | 'kb' | 'guide';

export type ThemeMode = 'light' | 'dark';
