import type { LLMModel } from '../types/model';

export interface VramPreset {
  label: string;
  vramGb: number | null;
  hint: string;
}

export const VRAM_PRESETS: VramPreset[] = [
  { label: '不限显存', vramGb: null, hint: '显示全部模型' },
  { label: '8G 显存', vramGb: 8, hint: 'RTX 4060 / 轻薄本' },
  { label: '16G 显存', vramGb: 16, hint: 'RTX 4060 Ti 16G / Mac 16G' },
  { label: '24G 显存', vramGb: 24, hint: 'RTX 4090 / 3090' },
  { label: '32G 统一内存', vramGb: 32, hint: 'RTX 5090 / Mac 32G' },
  { label: '64G 统一内存', vramGb: 64, hint: 'Mac Studio 64G / 双卡' },
  { label: '128G+ 集群', vramGb: 128, hint: 'Mac Studio 128G / 多卡' },
];

export interface VramMatchResult {
  status: 'none' | 'direct' | 'distilled' | 'incompatible';
  matchedLabel?: string;
  ollamaCmd?: string;
  requiredVramGb?: number;
}

/**
 * 「我的显卡能跑谁」匹配逻辑：
 * 预留 2GB 系统与上下文 KV Cache 余量（即 required <= vramGb - 2）。
 * 优先匹配满血版，若满血版显存不足则自动匹配最大的可运行蒸馏/轻量化变体。
 */
export function matchModelVram(
  model: LLMModel,
  selectedVramGb: number | null
): VramMatchResult {
  if (selectedVramGb === null) {
    return { status: 'none' };
  }

  const usableVram = Math.max(2, selectedVramGb - 2);
  const deploy = model.local_deploy;

  if (!deploy.can_run_local) {
    return { status: 'incompatible' };
  }

  if (
    typeof deploy.min_vram_gb_q4 === 'number' &&
    deploy.min_vram_gb_q4 <= usableVram
  ) {
    return {
      status: 'direct',
      matchedLabel: `满血 Q4 (${deploy.min_vram_gb_q4}G)`,
      ollamaCmd: deploy.ollama_cmd,
      requiredVramGb: deploy.min_vram_gb_q4,
    };
  }

  // 检查可运行的蒸馏/衍生变体，选显存需求最大（通常能力最强）的一个
  const fittingVariants = (deploy.distilled_variants || [])
    .filter((v) => v.min_vram_gb_q4 <= usableVram)
    .sort((a, b) => b.min_vram_gb_q4 - a.min_vram_gb_q4);

  if (fittingVariants.length > 0) {
    const best = fittingVariants[0];
    return {
      status: 'distilled',
      matchedLabel: `${best.name} (${best.min_vram_gb_q4}G)`,
      ollamaCmd: best.ollama_cmd,
      requiredVramGb: best.min_vram_gb_q4,
    };
  }

  return { status: 'incompatible' };
}
