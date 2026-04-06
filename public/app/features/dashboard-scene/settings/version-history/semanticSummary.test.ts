import { defaultDashboard } from '@grafana/schema';

import { buildSemanticSummary, getPanelIdsForHighlight } from './semanticSummary';
import { jsonDiff } from './utils';

describe('semanticSummary', () => {
  it('builds human-readable items for v1 panel title change', () => {
    const lhs = {
      ...defaultDashboard,
      uid: 'a',
      title: 'T',
      panels: [{ id: 2, type: 'timeseries', title: 'CPU', gridPos: { x: 0, y: 0, w: 12, h: 8 } }],
    };
    const rhs = {
      ...lhs,
      panels: [{ ...lhs.panels[0], title: 'CPU usage' }],
    };
    const items = buildSemanticSummary(lhs, rhs);
    const panelItem = items.find((i) => i.category === 'panels');
    expect(panelItem).toBeDefined();
    expect(panelItem?.panelId).toBe(2);
    expect(panelItem?.description).toContain('CPU');
  });

  it('extracts panel ids for highlight from v1 diffs', () => {
    const lhs = {
      ...defaultDashboard,
      uid: 'a',
      panels: [{ id: 5, type: 'timeseries', title: 'Mem', gridPos: { x: 0, y: 0, w: 12, h: 8 } }],
    };
    const rhs = {
      ...lhs,
      panels: [{ ...lhs.panels[0], title: 'Memory' }],
    };
    const diff = jsonDiff(lhs, rhs);
    const ids = getPanelIdsForHighlight(lhs, rhs, diff);
    expect(ids).toContain(5);
  });
});
