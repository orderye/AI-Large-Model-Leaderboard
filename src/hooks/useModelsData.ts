import { useEffect, useState } from 'react';
import type { ModelsDataset } from '../types/model';

interface UseModelsDataState {
  dataset: ModelsDataset | null;
  loading: boolean;
  error: string | null;
}

export function useModelsData(): UseModelsDataState {
  const [state, setState] = useState<UseModelsDataState>({
    dataset: null,
    loading: true,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch('/data/models.json', { cache: 'no-cache' });
        if (!res.ok) {
          throw new Error(`加载 models.json 失败 (HTTP ${res.status})`);
        }
        const json = (await res.json()) as ModelsDataset;
        if (!cancelled) {
          setState({ dataset: json, loading: false, error: null });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            dataset: null,
            loading: false,
            error: err instanceof Error ? err.message : '未知加载错误',
          });
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
