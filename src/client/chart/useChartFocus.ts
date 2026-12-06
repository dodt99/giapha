import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { FocusRequest } from './ChartView';
import type { PlacedCard } from './layout';
import type { ChartBox, ChartModel } from './model';

export interface Selection {
  cardKey: string;
  personId: string;
}

/**
 * Chọn người trên phả đồ và đưa người đó vào giữa màn hình: khi tìm kiếm, khi
 * mở trang với `?nguoi=<id>`, khi bấm ô tham chiếu.
 * @param reveal mở các nhánh đang thu gọn phía trên hộp cần hiện
 */
export function useChartFocus(model: ChartModel | null, reveal: (box: ChartBox) => void) {
  const [params] = useSearchParams();
  const param = params.get('nguoi');
  const [seenParam, setSeenParam] = useState<string | null>(null);
  const [want, setWant] = useState<{ id: string; n: number } | null>(null);
  const [applied, setApplied] = useState(0);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  /** Người được tìm nhưng không có trên phả đồ này. */
  const [missing, setMissing] = useState<string | null>(null);

  const request = useCallback((id: string) => setWant((w) => ({ id, n: (w?.n ?? 0) + 1 })), []);

  // Điều chỉnh state ngay khi render (thay vì trong effect) để không vẽ thừa một lần.
  if (param !== seenParam) {
    setSeenParam(param);
    if (param) setWant((w) => ({ id: param, n: (w?.n ?? 0) + 1 }));
  }
  if (model && want && want.n !== applied) {
    setApplied(want.n);
    const box = model.home.get(want.id) ?? model.appearances.get(want.id)?.[0];
    if (box) {
      reveal(box);
      const cardKey = `${box.key}#${box.cards.findIndex((c) => c.personId === want.id)}`;
      setSelected({ cardKey, personId: want.id });
      setFocus({ cardKey, nonce: want.n });
      setMissing(null);
    } else {
      setSelected(null);
      setMissing(want.id);
    }
  }

  const onSelect = useCallback(
    (card: PlacedCard | null) => {
      setMissing(null);
      if (!card) return setSelected(null);
      // Ô tham chiếu: nhảy tới chỗ người đó (hoặc các con) được vẽ đầy đủ.
      if (card.box.ref) return request(card.personId);
      setSelected({ cardKey: card.key, personId: card.personId });
    },
    [request],
  );

  const clear = useCallback(() => {
    setSelected(null);
    setMissing(null);
  }, []);

  return { selected, focus, missing, request, onSelect, clear };
}
