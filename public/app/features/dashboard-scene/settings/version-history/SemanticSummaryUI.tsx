import { css } from '@emotion/css';
import { useMemo, useState } from 'react';

import { GrafanaTheme2 } from '@grafana/data';
import { t } from '@grafana/i18n';
import { Box, Button, Select, Stack, Text, useStyles2 } from '@grafana/ui';

import {
  SemanticCategory,
  getSemanticCategoryOrder,
  groupSemanticSummaryByCategory,
  type SemanticSummaryItem,
} from './semanticSummary';

const INITIAL_VISIBLE = 10;
const EXPAND_CHUNK = 25;

function categoryLabel(cat: SemanticCategory): string {
  switch (cat) {
    case 'panels':
      return t('dashboard.version-history.semantic.category-panels', 'Panels');
    case 'layout':
      return t('dashboard.version-history.semantic.category-layout', 'Layout');
    case 'variables':
      return t('dashboard.version-history.semantic.category-variables', 'Variables');
    case 'time':
      return t('dashboard.version-history.semantic.category-time', 'Time range');
    case 'refresh':
      return t('dashboard.version-history.semantic.category-refresh', 'Refresh');
    case 'annotations':
      return t('dashboard.version-history.semantic.category-annotations', 'Annotations');
    case 'links':
      return t('dashboard.version-history.semantic.category-links', 'Links');
    case 'dashboard':
      return t('dashboard.version-history.semantic.category-dashboard', 'Dashboard');
    default:
      return t('dashboard.version-history.semantic.category-other', 'Other');
  }
}

type Props = {
  items: SemanticSummaryItem[];
};

export function SemanticSummaryUI({ items }: Props) {
  const styles = useStyles2(getStyles);
  const [filter, setFilter] = useState<SemanticCategory | 'all'>('all');
  const [extraByCategory, setExtraByCategory] = useState<Partial<Record<SemanticCategory, number>>>({});

  const grouped = useMemo(() => groupSemanticSummaryByCategory(items), [items]);

  const filterOptions = useMemo(() => {
    const opts: Array<{ label: string; value: SemanticCategory | 'all' }> = [
      { label: t('dashboard.version-history.semantic.filter-all', 'All changes'), value: 'all' },
    ];
    for (const cat of getSemanticCategoryOrder()) {
      const list = grouped.get(cat) ?? [];
      if (list.length > 0) {
        opts.push({ label: `${categoryLabel(cat)} (${list.length})`, value: cat });
      }
    }
    return opts;
  }, [grouped]);

  const selectedFilterOption =
    filterOptions.find((o) => o.value === filter) ?? filterOptions[0];

  const scrollToPanel = (panelId: number) => {
    const el = document.querySelector(`[data-version-compare-panel="${panelId}"]`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <Stack direction="column" gap={1}>
      <Stack justifyContent="space-between" alignItems="center" wrap>
        <Text element="h4" variant="h4">
          {t('dashboard.version-history.semantic.heading', 'Summary of changes')}
        </Text>
        <div className={styles.filterWidth}>
          <Select
            options={filterOptions}
            value={selectedFilterOption}
            onChange={(v) => {
              const val = v.value;
              if (val === 'all' || val === undefined) {
                setFilter('all');
                return;
              }
              if (getSemanticCategoryOrder().includes(val)) {
                setFilter(val);
              }
            }}
          />
        </div>
      </Stack>
      {getSemanticCategoryOrder().map((cat) => {
        const fullList = grouped.get(cat) ?? [];
        if (!fullList.length || (filter !== 'all' && filter !== cat)) {
          return null;
        }
        const extra = extraByCategory[cat] ?? 0;
        const limit = INITIAL_VISIBLE + extra;
        const visible = fullList.slice(0, limit);
        const hidden = fullList.length - visible.length;

        return (
          <Box key={cat} paddingY={0.5}>
            <Text variant="bodySmall" color="secondary">
              {categoryLabel(cat)}
            </Text>
            <ul className={styles.list}>
              {visible.map((item) => (
                <li key={`${item.key}-${item.description}`} className={styles.listItem}>
                  <span className={styles.itemLabel}>{item.label}:</span> {item.description}
                  {item.panelId != null && (
                    <Button
                      fill="text"
                      size="sm"
                      className={styles.jumpBtn}
                      onClick={() => scrollToPanel(item.panelId!)}
                    >
                      {t('dashboard.version-history.semantic.jump-to-panel', 'Show in preview')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
            {hidden > 0 && (
              <Button
                variant="secondary"
                size="sm"
                fill="text"
                onClick={() =>
                  setExtraByCategory((prev) => ({
                    ...prev,
                    [cat]: (prev[cat] ?? 0) + EXPAND_CHUNK,
                  }))
                }
              >
                {t('dashboard.version-history.semantic.show-more', 'Show {{count}} more', { count: hidden })}
              </Button>
            )}
          </Box>
        );
      })}
    </Stack>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  filterWidth: css({
    minWidth: 220,
  }),
  list: css({
    margin: `${theme.spacing(1)} 0 0 ${theme.spacing(3)}`,
    padding: 0,
    listStyle: 'disc',
  }),
  listItem: css({
    marginBottom: theme.spacing(0.5),
  }),
  itemLabel: css({
    fontWeight: theme.typography.fontWeightMedium,
  }),
  jumpBtn: css({
    marginLeft: theme.spacing(1),
    verticalAlign: 'baseline',
  }),
});
