export type TierColumn =
  | 'overseas_closed'
  | 'domestic_closed'
  | 'open_source'
  | 'edge_local';

export type AudienceMode = 'consumer' | 'dev';

export type ViewLayout = 'ladder' | 'ranking' | 'us_ranking' | 'cn_ranking';

export type ModelRegion = 'US' | 'CN' | 'OTHER';

export type DimensionKey =
  | 'overall'
  | 'aa_intelligence'
  | 'coding'
  | 'reasoning'
  | 'chinese'
  | 'multimodal'
  | 'office'
  | 'value';

export interface SubScores {
  arena: number | null;
  aa_intelligence: number | null;
  reasoning: number | null;
  coding: number | null;
  chinese: number | null;
  multimodal: number | null;
  office: number | null;
}

export interface BenchmarkDetailEntry {
  value?: number;
  reasoning?: number | null;
  math?: number | null;
  origin: 'live' | 'cache';
  matched?: string;
}

export interface ModelScores {
  public_overall: number;
  dev_overall: number;
  performance_index?: number;
  aa_overall?: number;
  aa_official_rank?: number | null;
  value_score: number;
  speed_score?: number;
  sub_scores: SubScores;
  raw_benchmarks?: SubScores;
  benchmark_details?: Record<string, BenchmarkDetailEntry>;
  is_preliminary: boolean;
}

export interface ConsumerMeta {
  one_liner: string;
  access_type: 'direct_cn' | 'proxy_needed';
  has_free_tier: boolean;
  best_for: string[];
  not_for?: string[];
  official_url: string;
}

export interface ApiPricing {
  input: number;
  output: number;
}

export interface DevMeta {
  is_open_weights: boolean;
  license: string;
  params_total_b: number | null;
  params_active_b: number | null;
  context_window_k: number;
  api_pricing_usd_per_1m: ApiPricing;
  blended_price_usd_per_1m?: number;
  speed_tps: number;
  ttft_sec: number;
}

export interface DistilledVariant {
  name: string;
  min_vram_gb_q4: number;
  ollama_cmd: string;
}

export interface LocalDeploy {
  can_run_local: boolean;
  min_vram_gb_q4: number | null;
  ollama_cmd?: string;
  vllm_cmd?: string;
  distilled_variants: DistilledVariant[];
}

export interface HuggingFaceHubInfo {
  repo_id: string;
  url: string;
  downloads_30d: number;
  likes: number;
  gated?: boolean;
  license?: string | null;
  last_modified?: string | null;
  download_cmd: string;
  origin: 'live' | 'cache' | 'static';
}

export interface ModelScopeHubInfo {
  repo_id: string;
  url: string;
  downloads: number;
  stars: number;
  license?: string | null;
  last_modified?: string | null;
  download_cmd: string;
  origin: 'live' | 'cache' | 'static';
}

export interface HubResources {
  huggingface?: HuggingFaceHubInfo;
  modelscope?: ModelScopeHubInfo;
}

export interface LLMModel {
  id: string;
  name: string;
  provider: string;
  region?: ModelRegion;
  release_date: string;
  is_archived: boolean;
  tier_column: TierColumn;
  scores: ModelScores;
  consumer_meta: ConsumerMeta;
  dev_meta: DevMeta;
  local_deploy: LocalDeploy;
  hub_resources?: HubResources;
  badges: string[];
}

export interface SourceHealth {
  source?: string;
  url?: string;
  records?: number;
  status: string;
  detail?: string;
  error?: string;
  snapshots?: string[];
}

export interface ModelsDataset {
  schema_version: string;
  updated_at: string;
  updated_date: string;
  model_count: number;
  sync_mode?: 'live' | 'offline_cache';
  scoring_version?: string;
  audit_passed?: boolean;
  sources?: Record<string, SourceHealth>;
  live_hits?: Record<string, number>;
  models: LLMModel[];
}

export interface TierColumnConfig {
  key: TierColumn;
  label: string;
  subtitle: string;
  accentClass: string;
  borderClass: string;
  glowClass: string;
  badgeClass: string;
  stripClass: string;
}

export const TIER_COLUMNS: TierColumnConfig[] = [
  {
    key: 'overseas_closed',
    label: '海外闭源',
    subtitle: 'OpenAI · Anthropic · Google · xAI',
    accentClass: 'text-accent',
    borderClass: 'border-line-strong',
    glowClass: 'from-slate-400/40 via-slate-300/20 to-transparent dark:from-slate-500/35 dark:to-transparent',
    badgeClass: 'bg-accent-soft text-accent border-accent/30',
    stripClass: 'bg-accent dark:bg-accent',
  },
  {
    key: 'domestic_closed',
    label: '国内闭源',
    subtitle: '通义 · 豆包 · 智谱 · Kimi · 文心',
    accentClass: 'text-rust',
    borderClass: 'border-line-strong',
    glowClass: 'from-slate-400/40 via-slate-300/20 to-transparent dark:from-slate-500/35 dark:to-transparent',
    badgeClass: 'bg-rust-soft text-rust border-rust/30',
    stripClass: 'bg-rust dark:bg-rust',
  },
  {
    key: 'open_source',
    label: '开源旗舰',
    subtitle: 'DeepSeek · Qwen3 · Llama 4',
    accentClass: 'text-indigo-700 dark:text-indigo-300',
    borderClass: 'border-line-strong',
    glowClass: 'from-slate-400/40 via-slate-300/20 to-transparent dark:from-slate-500/35 dark:to-transparent',
    badgeClass: 'bg-indigo-100 text-indigo-700 border-indigo-300/60 dark:bg-indigo-900/40 dark:text-indigo-300',
    stripClass: 'bg-indigo-500 dark:bg-indigo-300',
  },
  {
    key: 'edge_local',
    label: '端侧 / 轻量',
    subtitle: '消费级显卡 / Mac 本地可跑',
    accentClass: 'text-amber-700 dark:text-amber-300',
    borderClass: 'border-line-strong',
    glowClass: 'from-slate-400/40 via-slate-300/20 to-transparent dark:from-slate-500/35 dark:to-transparent',
    badgeClass: 'bg-amber-100 text-amber-700 border-amber-300/60 dark:bg-amber-900/40 dark:text-amber-300',
    stripClass: 'bg-amber-500 dark:bg-amber-300',
  },
];

export interface DimensionConfig {
  key: DimensionKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const DIMENSIONS: DimensionConfig[] = [
  {
    key: 'overall',
    label: '综合战力',
    shortLabel: '综合',
    description: '分榜矩阵合成：选型版 62% 硬核性能指数(AA+推理+编程·几何防偏科) + 18% Arena + 12% 中文 + 8% 多模态（缺项最大收缩 18%）；极客版 80% 极客性能指数 + 8% Arena + 8% 速度 + 4% 上下文',
  },
  {
    key: 'aa_intelligence',
    label: 'AA 智力榜',
    shortLabel: 'AA智力',
    description: '纯官方算法：100% 采用 Artificial Analysis Intelligence Index 客观智力原始分与官方排行',
  },
  {
    key: 'coding',
    label: '编程开发',
    shortLabel: '编程',
    description: '绝对锚点+贝叶斯防刷榜：38% SWE-bench(单次尝试) + 24% LiveCodeBench + 24% LiveBench + 14% AA SciCode，按覆盖源数量自适应收缩（单源 32% → 三源以上 12%）',
  },
  {
    key: 'reasoning',
    label: '逻辑推理',
    shortLabel: '推理',
    description: '高阶抗污染题库标定：45% LiveBench（84 分→80 / 94 分→90 收紧锚点）+ 25% AA AIME/MATH-500 + 18% AA GPQA + 12% AA HLE',
  },
  {
    key: 'chinese',
    label: '中文写作',
    shortLabel: '中文',
    description: '本土化语境协同算法：75% LMArena 中文子榜 Elo + 15% 综合语言流畅度 + 10% 逻辑严密性',
  },
  {
    key: 'multimodal',
    label: '多模态视觉',
    shortLabel: '多模态',
    description: '纯视觉门控融合算法：仅含原生视觉模型，78% LMArena Vision Elo + 12% 视觉逻辑推理 + 10% AA 智力底座',
  },
  {
    key: 'office',
    label: '办公文档',
    shortLabel: '办公',
    description: '真实办公文档能力：70% GDPval（经济学价值知识工作任务，人类专家 ≈ 1450 → 62 分，Command Code 榜单实测）+ 16% 中文写作 + 8% 推理 + 6% 多模态；无实测的模型按能力先验估值并标记「初评」',
  },
  {
    key: 'value',
    label: 'API 性价比',
    shortLabel: '性价比',
    description: '帕累托能力门槛曲线：max(性能指数−48,1)^1.85 / ln(3:1混合价+1.15) × 速度(10%)/上下文(4%)工程加成',
  },
];
