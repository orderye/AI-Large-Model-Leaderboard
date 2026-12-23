import type {
  AudienceMode,
  DimensionKey,
  ViewLayout,
} from '../types/model';

export interface UrlState {
  view: ViewLayout;
  mode: AudienceMode;
  dimension: DimensionKey;
  modelId: string | null;
  query: string;
  vram: number | null;
  archived: boolean;
  lang: string | null;
}

const VIEWS: ViewLayout[] = ['ladder', 'ranking', 'us_ranking', 'cn_ranking'];
const MODES: AudienceMode[] = ['consumer', 'dev'];
const DIMENSIONS: DimensionKey[] = [
  'overall',
  'aa_intelligence',
  'coding',
  'reasoning',
  'chinese',
  'multimodal',
  'office',
  'value',
];

export function parseUrlState(): UrlState {
  const params = new URLSearchParams(window.location.search);
  const viewRaw = params.get('view');
  const modeRaw = params.get('mode');
  const dimRaw = params.get('dimension');
  const vramRaw = params.get('vram');
  const vram = vramRaw ? Number(vramRaw) : null;

  return {
    view: (VIEWS as string[]).includes(viewRaw ?? '')
      ? (viewRaw as ViewLayout)
      : 'ladder',
    mode: (MODES as string[]).includes(modeRaw ?? '')
      ? (modeRaw as AudienceMode)
      : 'consumer',
    dimension: (DIMENSIONS as string[]).includes(dimRaw ?? '')
      ? (dimRaw as DimensionKey)
      : 'overall',
    modelId: params.get('model'),
    query: params.get('q') ?? '',
    vram: vram !== null && Number.isFinite(vram) && vram > 0 ? vram : null,
    archived: params.get('archived') === '1',
    lang: params.get('lang'),
  };
}

export function serializeUrlState(state: {
  view: ViewLayout;
  mode: AudienceMode;
  dimension: DimensionKey;
  modelId: string | null;
  query: string;
  vram: number | null;
  archived: boolean;
  lang: string | null;
}): string {
  const params = new URLSearchParams();
  if (state.view !== 'ladder') params.set('view', state.view);
  if (state.dimension !== 'overall') params.set('dimension', state.dimension);
  if (state.mode !== 'consumer') params.set('mode', state.mode);
  if (state.modelId) params.set('model', state.modelId);
  if (state.query) params.set('q', state.query);
  if (state.vram !== null) params.set('vram', String(state.vram));
  if (state.archived) params.set('archived', '1');
  if (state.lang) params.set('lang', state.lang);
  const qs = params.toString();
  return qs ? `?${qs}` : window.location.pathname;
}
