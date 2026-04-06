import { css } from '@emotion/css';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { GrafanaTheme2 } from '@grafana/data';
import { t } from '@grafana/i18n';
import { RefreshEvent } from '@grafana/runtime';
import { sceneGraph } from '@grafana/scenes';
import { Alert, Box, Button, Checkbox, Stack, Text, useStyles2 } from '@grafana/ui';
import NativeScrollbar from 'app/core/components/NativeScrollbar';

import { DashboardScene } from '../../scene/DashboardScene';

import { VersionCompareHighlightProvider } from './VersionCompareHighlightContext';
import { buildVersionPreviewScene } from './versionHistoryPreviewScenes';

type Props = {
  dashboardUid: string;
  baseVersion: number;
  newVersion: number;
  lhs: object;
  rhs: object;
  /** Panel ids to outline when known from the diff */
  changedPanelIds: number[];
  children?: ReactNode;
};

const emptyHighlight = new Set<number>();

export function VersionHistoryRenderedCompare({
  dashboardUid,
  baseVersion,
  newVersion,
  lhs,
  rhs,
  changedPanelIds,
  children,
}: Props) {
  const styles = useStyles2(getStyles);
  const [syncTime, setSyncTime] = useState(true);
  const [outlineChanged, setOutlineChanged] = useState(true);
  const syncingRef = useRef(false);

  const leftScene = useMemo(
    () => buildVersionPreviewScene(dashboardUid, baseVersion, lhs),
    [dashboardUid, baseVersion, lhs]
  );
  const rightScene = useMemo(
    () => buildVersionPreviewScene(dashboardUid, newVersion, rhs),
    [dashboardUid, newVersion, rhs]
  );

  const highlightSet = useMemo(() => {
    if (!outlineChanged || changedPanelIds.length === 0) {
      return emptyHighlight;
    }
    return new Set(changedPanelIds);
  }, [changedPanelIds, outlineChanged]);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    if (leftScene) {
      cleanups.push(leftScene.activate());
    }
    if (rightScene) {
      cleanups.push(rightScene.activate());
    }
    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [leftScene, rightScene]);

  useEffect(() => {
    if (!syncTime || !leftScene || !rightScene) {
      return;
    }
    const leftTr = sceneGraph.getTimeRange(leftScene);
    const rightTr = sceneGraph.getTimeRange(rightScene);

    const subLeft = leftTr.subscribeToState((newState, prevState) => {
      if (syncingRef.current || newState.value === prevState.value) {
        return;
      }
      syncingRef.current = true;
      rightTr.onTimeRangeChange(newState.value);
      queueMicrotask(() => {
        syncingRef.current = false;
      });
    });

    const subRight = rightTr.subscribeToState((newState, prevState) => {
      if (syncingRef.current || newState.value === prevState.value) {
        return;
      }
      syncingRef.current = true;
      leftTr.onTimeRangeChange(newState.value);
      queueMicrotask(() => {
        syncingRef.current = false;
      });
    });

    return () => {
      subLeft.unsubscribe();
      subRight.unsubscribe();
    };
  }, [leftScene, rightScene, syncTime]);

  const refreshBoth = () => {
    leftScene?.publishEvent(new RefreshEvent());
    rightScene?.publishEvent(new RefreshEvent());
  };

  if (!leftScene || !rightScene) {
    return (
      <Alert
        severity="info"
        title={t(
          'dashboard.version-history.rendered-compare.unavailable-title',
          'Visual preview unavailable'
        )}
      >
        {t(
          'dashboard.version-history.rendered-compare.unavailable-body',
          'These versions cannot be rendered side by side. Use the summary and JSON diff below.'
        )}
      </Alert>
    );
  }

  return (
    <VersionCompareHighlightProvider changedPanelIds={highlightSet}>
      <Stack direction="column" gap={1}>
        <Stack justifyContent="space-between" alignItems="center" wrap>
          <Text element="h4" variant="h4">
            {t('dashboard.version-history.rendered-compare.heading', 'Visual comparison')}
          </Text>
          <Stack gap={2} alignItems="center">
            <Checkbox
              label={t('dashboard.version-history.rendered-compare.sync-time', 'Sync time range')}
              value={syncTime}
              onChange={(e) => setSyncTime(Boolean(e.currentTarget.checked))}
            />
            {changedPanelIds.length > 0 && (
              <Checkbox
                label={t('dashboard.version-history.rendered-compare.outline-changed', 'Outline changed panels')}
                value={outlineChanged}
                onChange={(e) => setOutlineChanged(Boolean(e.currentTarget.checked))}
              />
            )}
            <Button variant="secondary" size="sm" icon="sync" onClick={refreshBoth}>
              {t('dashboard.version-history.rendered-compare.refresh-both', 'Refresh both')}
            </Button>
          </Stack>
        </Stack>
        {children}
        <div className={styles.splitRow}>
          <PreviewPane
            label={t('dashboard.version-history.rendered-compare.version-old', 'Version {{v}}', { v: baseVersion })}
            scene={leftScene}
            styles={styles}
          />
          <PreviewPane
            label={t('dashboard.version-history.rendered-compare.version-new', 'Version {{v}}', { v: newVersion })}
            scene={rightScene}
            styles={styles}
          />
        </div>
      </Stack>
    </VersionCompareHighlightProvider>
  );
}

function PreviewPane({
  label,
  scene,
  styles,
}: {
  label: string;
  scene: DashboardScene;
  styles: ReturnType<typeof getStyles>;
}) {
  const { controls, body } = scene.useState();

  return (
    <div className={styles.pane}>
      <Text variant="bodySmall" color="secondary">
        {label}
      </Text>
      <Box borderColor="weak" borderStyle="solid" borderWidth={1} className={styles.paneInner}>
        <NativeScrollbar>
          <div className={styles.previewChrome}>
            {controls && (
              <div className={styles.controlsSticky}>
                <controls.Component model={controls} />
              </div>
            )}
            <div className={styles.bodyArea}>
              <body.Component model={body} />
            </div>
          </div>
        </NativeScrollbar>
      </Box>
    </div>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  splitRow: css({
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: theme.spacing(2),
    width: '100%',
    minHeight: 420,
    [theme.breakpoints.down('md')]: {
      gridTemplateColumns: '1fr',
    },
  }),
  pane: css({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    minWidth: 0,
  }),
  paneInner: css({
    borderRadius: theme.shape.borderRadius(),
    overflow: 'hidden',
    flex: 1,
    minHeight: 380,
    background: theme.colors.background.canvas,
  }),
  previewChrome: css({
    display: 'flex',
    flexDirection: 'column',
    minHeight: 360,
  }),
  controlsSticky: css({
    position: 'sticky',
    top: 0,
    zIndex: 1,
    background: theme.colors.background.primary,
    borderBottom: `1px solid ${theme.colors.border.weak}`,
  }),
  bodyArea: css({
    flex: 1,
    padding: theme.spacing(1),
  }),
});
