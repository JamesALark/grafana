import { css, cx } from '@emotion/css';
import { useMemo } from 'react';

import { GrafanaTheme2 } from '@grafana/data';
import { Trans, t } from '@grafana/i18n';
import { Button, ModalsController, CollapsableSection, useStyles2, Stack, Icon, Box, Alert } from '@grafana/ui';
import { DecoratedRevisionModel } from 'app/features/dashboard/types/revisionModels';
import { DiffGroup } from 'app/features/dashboard-scene/settings/version-history/DiffGroup';
import { DiffViewer } from 'app/features/dashboard-scene/settings/version-history/DiffViewer';
import { SemanticSummaryUI } from 'app/features/dashboard-scene/settings/version-history/SemanticSummaryUI';
import { VersionHistoryRenderedCompare } from 'app/features/dashboard-scene/settings/version-history/VersionHistoryRenderedCompare';
import { buildSemanticSummary, getPanelIdsForHighlight } from 'app/features/dashboard-scene/settings/version-history/semanticSummary';
import { jsonDiff } from 'app/features/dashboard-scene/settings/version-history/utils';

import { RevertDashboardModal } from './RevertDashboardModal';

type DiffViewProps = {
  isNewLatest: boolean;
  newInfo: DecoratedRevisionModel;
  baseInfo: DecoratedRevisionModel;
  diffData: { lhs: object; rhs: object };
};

export const VersionHistoryComparison = ({ baseInfo, newInfo, diffData, isNewLatest }: DiffViewProps) => {
  const diff = jsonDiff(diffData.lhs, diffData.rhs);
  const styles = useStyles2(getStyles);
  const semanticItems = useMemo(() => buildSemanticSummary(diffData.lhs, diffData.rhs), [diffData.lhs, diffData.rhs]);
  const panelHighlightIds = useMemo(() => getPanelIdsForHighlight(diffData.lhs, diffData.rhs, diff), [diffData.lhs, diffData.rhs, diff]);
  const { technicalGroups, technicalCount, hasSchemaChange } = useMemo(() => {
    let count = 0;
    for (const [key, changes] of Object.entries(diff)) {
      if (key === 'schemaVersion') {
        continue;
      }
      count += changes.length;
    }
    const entries = Object.entries(diff).filter(([key]) => key !== 'schemaVersion');
    return {
      technicalGroups: entries,
      technicalCount: count,
      hasSchemaChange: Boolean(diff.schemaVersion?.length),
    };
  }, [diff]);
  const showTechnicalDiffGroups = technicalCount < 15;

  return (
    <Stack direction="column" gap={1}>
      <Stack justifyContent="space-between" alignItems="center">
        <Stack alignItems="center">
          <span className={cx(styles.versionInfo, styles.noMarginBottom)}>
            <Trans
              i18nKey="dashboard.version-history-comparison.old-updated-by"
              values={{ version: baseInfo.version, editor: baseInfo.createdBy, timeAgo: baseInfo.ageString }}
            >
              <strong>Version {'{{version}}'}</strong> updated by {'{{editor}}'} {'{{timeAgo}}'}
            </Trans>
            {baseInfo.message}
          </span>
          <Icon name="arrow-right" size="sm" />
          <span className={styles.versionInfo}>
            <Trans
              i18nKey="dashboard.version-history-comparison.new-updated-by"
              values={{ version: newInfo.version, editor: newInfo.createdBy, timeAgo: newInfo.ageString }}
            >
              <strong>Version {'{{version}}'}</strong> updated by {'{{editor}}'} {'{{timeAgo}}'}
            </Trans>
            {newInfo.message}
          </span>
        </Stack>
        {isNewLatest && (
          <ModalsController>
            {({ showModal, hideModal }) => (
              <Button
                variant="destructive"
                icon="history"
                onClick={() => {
                  showModal(RevertDashboardModal, {
                    id: baseInfo.id,
                    version: baseInfo.version,
                    hideModal,
                  });
                }}
              >
                <Trans
                  i18nKey="dashboard.version-history-comparison.button-restore"
                  values={{ version: baseInfo.version }}
                >
                  Restore to version {'{{version}}'}
                </Trans>
              </Button>
            )}
          </ModalsController>
        )}
      </Stack>

      <VersionHistoryRenderedCompare
        dashboardUid={baseInfo.uid}
        baseVersion={baseInfo.version}
        newVersion={newInfo.version}
        lhs={diffData.lhs}
        rhs={diffData.rhs}
        changedPanelIds={panelHighlightIds}
      >
        <SemanticSummaryUI items={semanticItems} />
      </VersionHistoryRenderedCompare>

      {hasSchemaChange && (
        <Box paddingY={1}>
          <Alert
            severity="info"
            title={t('dashboard.version-history.schema-change-title', 'Schema or format changed')}
          >
            {t(
              'dashboard.version-history.schema-change-body',
              'Dashboard schema version differs between these revisions; use the JSON diff for full detail.'
            )}
          </Alert>
        </Box>
      )}

      {showTechnicalDiffGroups ? (
        technicalGroups.map(([key, diffs]) => <DiffGroup diffs={diffs} key={key} title={key} />)
      ) : (
        <Alert
          severity="info"
          title={t('dashboard.version-history.many-changes-title', 'Many technical changes')}
        >
          {t(
            'dashboard.version-history.many-changes-body',
            'Too many field-level changes to list here. Open the JSON diff for the full patch.'
          )}
        </Alert>
      )}

      <Box paddingTop={2}>
        <CollapsableSection
          isOpen={false}
          label={t('dashboard.version-history-comparison.label-view-json-diff', 'View JSON diff')}
        >
          <DiffViewer
            oldValue={JSON.stringify(diffData.lhs, null, 2)}
            newValue={JSON.stringify(diffData.rhs, null, 2)}
          />
        </CollapsableSection>
      </Box>
    </Stack>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  versionInfo: css({
    color: theme.colors.text.secondary,
    fontSize: theme.typography.bodySmall.fontSize,
  }),
  noMarginBottom: css({
    marginBottom: 0,
  }),
});
