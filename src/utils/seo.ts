import { DIMENSIONS } from '../types/model';
import type {
  AudienceMode,
  DimensionKey,
  LLMModel,
  ViewLayout,
} from '../types/model';

export const SITE_ORIGIN = 'https://orderye.github.io';
export const SITE_BASE = '/AI-Large-Model-Leaderboard/';

const DIMENSION_EN: Record<DimensionKey, string> = {
  overall: 'Overall',
  aa_intelligence: 'AA Intelligence',
  coding: 'Coding',
  reasoning: 'Reasoning',
  chinese: 'Chinese',
  multimodal: 'Multimodal',
  office: 'Office Documents',
  value: 'API Value',
};

const VIEW_ZH: Record<ViewLayout, string> = {
  ladder: '四列天梯',
  ranking: 'AA 综合榜',
  us_ranking: '美国大模型综合排行榜',
  cn_ranking: '中国大模型综合排行榜',
};

const VIEW_EN: Record<ViewLayout, string> = {
  ladder: 'Ladder',
  ranking: 'AA Ranking',
  us_ranking: 'US Models Ranking',
  cn_ranking: 'China Models Ranking',
};

export function buildCanonicalUrl(state: {
  view: ViewLayout;
  mode: AudienceMode;
  dimension: DimensionKey;
  modelId: string | null;
  lang: string | null;
}): string {
  const params = new URLSearchParams();
  if (state.view !== 'ladder') params.set('view', state.view);
  if (state.dimension !== 'overall') params.set('dimension', state.dimension);
  if (state.mode !== 'consumer') params.set('mode', state.mode);
  if (state.modelId) params.set('model', state.modelId);
  if (state.lang) params.set('lang', state.lang);
  const qs = params.toString();
  return `${SITE_ORIGIN}${SITE_BASE}${qs ? `?${qs}` : ''}`;
}

export function computeSeoTitle(state: {
  view: ViewLayout;
  mode: AudienceMode;
  dimension: DimensionKey;
  detailModel: LLMModel | null;
  lang: string | null;
}): string {
  const { view, mode, dimension, detailModel, lang } = state;
  const isEn = lang === 'en';

  if (detailModel) {
    return isEn
      ? `${detailModel.name} — LLM Leaderboard 2026`
      : `${detailModel.name}（${detailModel.provider}）· AI 大模型天梯榜 2026`;
  }

  if (view !== 'ladder') {
    return isEn
      ? `${VIEW_EN[view]} 2026 · LLM Leaderboard`
      : `${VIEW_ZH[view]} 2026 · AI 大模型天梯榜`;
  }

  const dimZh = DIMENSIONS.find((d) => d.key === dimension)?.label ?? '综合战力';
  const dimEn = DIMENSION_EN[dimension];
  const modeZh = mode === 'dev' ? '极客版' : '选型版';
  const modeEn = mode === 'dev' ? 'Developer' : 'Consumer';

  return isEn
    ? `${dimEn} — ${modeEn} · LLM Leaderboard 2026`
    : `${dimZh}天梯图（${modeZh}）2026 · AI 大模型天梯榜`;
}

export function applySeo(state: {
  view: ViewLayout;
  mode: AudienceMode;
  dimension: DimensionKey;
  detailModel: LLMModel | null;
  lang: string | null;
}): void {
  document.title = computeSeoTitle(state);

  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonical) {
    canonical.href = buildCanonicalUrl({
      view: state.view,
      mode: state.mode,
      dimension: state.dimension,
      modelId: state.detailModel?.id ?? null,
      lang: state.lang,
    });
  }

  const desc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
  if (desc && state.detailModel) {
    const m = state.detailModel;
    desc.content = state.lang === 'en'
      ? `${m.name} by ${m.provider} — overall ${m.scores.public_overall.toFixed(1)} on the LLM Leaderboard 2026. ${m.consumer_meta.one_liner}`
      : `${m.name}（${m.provider}）综合战力 ${m.scores.public_overall.toFixed(1)} 分 · AI 大模型天梯榜 2026。${m.consumer_meta.one_liner}`;
  }
}
