import { defaultDashboard } from '@grafana/schema';

import { buildVersionPreviewScene } from './versionHistoryPreviewScenes';

describe('versionHistoryPreviewScenes', () => {
  it('builds a scene from v1 dashboard json', () => {
    const data = {
      ...defaultDashboard,
      uid: 'test-uid',
      title: 'Preview',
      panels: [
        {
          id: 1,
          type: 'text',
          title: 'Hello',
          gridPos: { x: 0, y: 0, w: 12, h: 4 },
          options: { content: 'x', mode: 'markdown' },
        },
      ],
    };
    const scene = buildVersionPreviewScene('test-uid', 3, data);
    expect(scene).not.toBeNull();
    expect(scene?.state.title).toBe('Preview');
    expect(scene?.state.meta.isEmbedded).toBe(true);
  });
});
