import { get, isNaN, toNumber } from 'lodash';

import { t } from '@grafana/i18n';
import { Spec as DashboardV2Spec } from '@grafana/schema/apis/dashboard.grafana.app/v2';
import { isRecord } from 'app/core/utils/isRecord';
import { isDashboardV2Spec } from 'app/features/dashboard/api/utils';

import { Diff, Diffs, jsonDiff } from './utils';

export type SemanticCategory =
  | 'panels'
  | 'variables'
  | 'time'
  | 'refresh'
  | 'annotations'
  | 'links'
  | 'dashboard'
  | 'layout'
  | 'other';

export type SemanticSummaryItem = {
  category: SemanticCategory;
  /** Stable key for React list + jump-to-panel (numeric panel id when known) */
  key: string;
  /** Short heading, e.g. panel title or variable name */
  label: string;
  /** Human-readable sentence */
  description: string;
  panelId?: number;
};

const CATEGORY_ORDER: SemanticCategory[] = [
  'panels',
  'layout',
  'variables',
  'time',
  'refresh',
  'annotations',
  'links',
  'dashboard',
  'other',
];

const MAX_ITEMS_PER_CATEGORY = 25;

function isNumericSegment(seg: string): boolean {
  return !isNaN(toNumber(seg));
}

function v1PanelAt(lhs: object, rhs: object, index: number): { title?: string; id?: number } {
  const panels = get(lhs, 'panels') ?? get(rhs, 'panels');
  if (!Array.isArray(panels) || index < 0 || index >= panels.length) {
    return {};
  }
  const raw = panels[index];
  if (!isRecord(raw)) {
    return {};
  }
  const title = typeof raw.title === 'string' ? raw.title : undefined;
  const id = typeof raw.id === 'number' ? raw.id : undefined;
  return { title, id };
}

function v1VariableAt(lhs: object, rhs: object, index: number): { name?: string } {
  const list = get(lhs, 'templating.list') ?? get(rhs, 'templating.list');
  if (!Array.isArray(list) || index < 0 || index >= list.length) {
    return {};
  }
  const raw = list[index];
  if (!isRecord(raw)) {
    return {};
  }
  const name = typeof raw.name === 'string' ? raw.name : undefined;
  return { name };
}

function v2ElementLabel(spec: object, elementKey: string): string {
  const elements = isRecord(spec) ? spec.elements : undefined;
  if (!isRecord(elements)) {
    return elementKey;
  }
  const el = elements[elementKey];
  if (!isRecord(el)) {
    return elementKey;
  }
  const inner = isRecord(el.spec) && typeof el.spec.title === 'string' ? el.spec.title : undefined;
  return inner ?? elementKey;
}

function categorizeV1Path(path: string[]): SemanticCategory {
  const [a, b] = path;
  if (a === 'panels' && b !== undefined) {
    return 'panels';
  }
  if (a === 'rows' || a === 'layout') {
    return 'layout';
  }
  if (a === 'templating' && b === 'list') {
    return 'variables';
  }
  if (a === 'time' || a === 'timezone' || a === 'weekStart' || a === 'fiscalYearStartMonth') {
    return 'time';
  }
  if (a === 'refresh' || a === 'timepicker') {
    return 'refresh';
  }
  if (a === 'annotations') {
    return 'annotations';
  }
  if (a === 'links') {
    return 'links';
  }
  if (a === 'title' || a === 'description' || a === 'tags' || a === 'editable' || a === 'graphTooltip' || a === 'schemaVersion' || a === 'version' || a === 'uid') {
    return 'dashboard';
  }
  return 'other';
}

function categorizeV2Path(path: string[]): SemanticCategory {
  const [a, b, c] = path;
  if (a === 'elements' && b) {
    if (c === 'spec' || c === 'kind') {
      return 'panels';
    }
    return 'panels';
  }
  if (a === 'layout') {
    return 'layout';
  }
  if (a === 'variables') {
    return 'variables';
  }
  if (a === 'timeSettings') {
    if (b === 'autoRefresh' || b === 'autoRefreshIntervals' || b === 'hideTimepicker') {
      return 'refresh';
    }
    return 'time';
  }
  if (a === 'annotations') {
    return 'annotations';
  }
  if (a === 'links') {
    return 'links';
  }
  if (a === 'title' || a === 'description' || a === 'tags' || a === 'editable' || a === 'cursorSync' || a === 'preload') {
    return 'dashboard';
  }
  return 'other';
}

function describeDiffOp(diff: Diff): string {
  if (diff.op === 'add') {
    return 'Added';
  }
  if (diff.op === 'remove') {
    return 'Removed';
  }
  return 'Changed';
}

function buildV1Item(path: string[], diff: Diff, lhs: object, rhs: object): SemanticSummaryItem {
  const category = categorizeV1Path(path);
  const [a, b, c] = path;

  if (a === 'panels' && b !== undefined && isNumericSegment(b)) {
    const idx = toNumber(b);
    const { title, id } = v1PanelAt(lhs, rhs, idx);
    const label = title ?? `Panel ${idx + 1}`;
    const tail = path.slice(2).join('.') || 'panel';
    const key = id != null ? `panel-${id}` : `panel-idx-${idx}`;
    return {
      category,
      key,
      label,
      description: `${describeDiffOp(diff)} panel “${label}” (${tail})`,
      panelId: id,
    };
  }

  if (a === 'templating' && b === 'list' && c !== undefined && isNumericSegment(c)) {
    const idx = toNumber(c);
    const { name } = v1VariableAt(lhs, rhs, idx);
    const label = name ?? `Variable ${idx + 1}`;
    const tail = path.slice(3).join('.') || 'variable';
    return {
      category,
      key: `var-${label}-${idx}`,
      label,
      description: `${describeDiffOp(diff)} variable “${label}” (${tail})`,
    };
  }

  if (a === 'time') {
    return {
      category,
      key: path.join('.'),
      label: t('dashboard.version-history.semantic.label-time-range', 'Time range'),
      description: `${describeDiffOp(diff)} ${t('dashboard.version-history.semantic.desc-time-range', 'dashboard time range')} (${path.join('.')})`,
    };
  }

  if (a === 'refresh') {
    return {
      category: 'refresh',
      key: 'refresh',
      label: t('dashboard.version-history.semantic.label-refresh', 'Refresh'),
      description: `${describeDiffOp(diff)} ${t('dashboard.version-history.semantic.desc-auto-refresh', 'auto-refresh interval')}`,
    };
  }

  if (a === 'annotations') {
    return {
      category,
      key: path.join('.'),
      label: t('dashboard.version-history.semantic.label-annotations', 'Annotations'),
      description: `${describeDiffOp(diff)} ${t('dashboard.version-history.semantic.desc-annotations', 'annotations')} (${path.join('.')})`,
    };
  }

  if (a === 'links') {
    return {
      category,
      key: path.join('.'),
      label: t('dashboard.version-history.semantic.label-dashboard-links', 'Dashboard links'),
      description: `${describeDiffOp(diff)} ${t('dashboard.version-history.semantic.desc-dashboard-links', 'dashboard links')} (${path.join('.')})`,
    };
  }

  const label = path.slice(0, 3).join('.') || 'dashboard';
  return {
    category,
    key: path.join('.'),
    label,
    description: `${describeDiffOp(diff)} ${label}`,
  };
}

function buildV2Item(path: string[], diff: Diff, spec: DashboardV2Spec): SemanticSummaryItem {
  const category = categorizeV2Path(path);
  const [a, b] = path;

  if (a === 'elements' && b) {
    const label = v2ElementLabel(spec, b);
    const tail = path.slice(2).join('.') || 'element';
    return {
      category,
      key: `element-${b}`,
      label,
      description: `${describeDiffOp(diff)} “${label}” (${tail})`,
    };
  }

  if (a === 'variables' && b !== undefined && isNumericSegment(b)) {
    const idx = toNumber(b);
    const vars = Array.isArray(spec.variables) ? spec.variables : undefined;
    const entry = vars?.[idx];
    const name =
      isRecord(entry) && isRecord(entry.spec) && typeof entry.spec.name === 'string' ? entry.spec.name : undefined;
    const label = name ?? `Variable ${idx + 1}`;
    const tail = path.slice(2).join('.') || 'variable';
    return {
      category,
      key: `var-v2-${label}-${idx}`,
      label,
      description: `${describeDiffOp(diff)} variable “${label}” (${tail})`,
    };
  }

  if (a === 'timeSettings') {
    const label = path[1] ? `Time settings (${path[1]})` : 'Time settings';
    return {
      category: path[1] === 'autoRefresh' || path[1] === 'autoRefreshIntervals' ? 'refresh' : 'time',
      key: path.join('.'),
      label,
      description: `${describeDiffOp(diff)} ${path.join('.')}`,
    };
  }

  const label = path.slice(0, 3).join('.') || 'dashboard';
  return {
    category,
    key: path.join('.'),
    label,
    description: `${describeDiffOp(diff)} ${label}`,
  };
}

function buildItem(path: string[], diff: Diff, lhs: object, rhs: object): SemanticSummaryItem {
  if (isDashboardV2Spec(lhs)) {
    return buildV2Item(path, diff, lhs);
  }
  if (isDashboardV2Spec(rhs)) {
    return buildV2Item(path, diff, rhs);
  }
  return buildV1Item(path, diff, lhs, rhs);
}

/** Dedupe by stable path prefix so multiple field changes on the same panel stay distinct */
function dedupeItems(items: SemanticSummaryItem[]): SemanticSummaryItem[] {
  const seen = new Set<string>();
  const out: SemanticSummaryItem[] = [];
  for (const item of items) {
    const dedupeKey = `${item.category}:${item.key}:${item.description}`;
    if (seen.has(dedupeKey)) {
      continue;
    }
    seen.add(dedupeKey);
    out.push(item);
  }
  return out;
}

export function buildSemanticSummary(lhs: object, rhs: object): SemanticSummaryItem[] {
  const grouped = jsonDiff(lhs, rhs);
  const items: SemanticSummaryItem[] = [];
  for (const diffs of Object.values(grouped)) {
    for (const diff of diffs) {
      if (!diff.path.length) {
        continue;
      }
      items.push(buildItem(diff.path, diff, lhs, rhs));
    }
  }
  return dedupeItems(items);
}

export function groupSemanticSummaryByCategory(items: SemanticSummaryItem[]): Map<SemanticCategory, SemanticSummaryItem[]> {
  const map = new Map<SemanticCategory, SemanticSummaryItem[]>();
  for (const cat of CATEGORY_ORDER) {
    map.set(cat, []);
  }
  for (const item of items) {
    const list = map.get(item.category) ?? [];
    list.push(item);
    map.set(item.category, list);
  }
  return map;
}

export function getSemanticCategoryOrder(): SemanticCategory[] {
  return [...CATEGORY_ORDER];
}

export function capItemsPerCategory(
  map: Map<SemanticCategory, SemanticSummaryItem[]>,
  maxPerCategory = MAX_ITEMS_PER_CATEGORY
): { capped: Map<SemanticCategory, SemanticSummaryItem[]>; hiddenCounts: Map<SemanticCategory, number> } {
  const capped = new Map<SemanticCategory, SemanticSummaryItem[]>();
  const hiddenCounts = new Map<SemanticCategory, number>();
  for (const [cat, list] of map) {
    if (list.length <= maxPerCategory) {
      capped.set(cat, list);
      hiddenCounts.set(cat, 0);
    } else {
      capped.set(cat, list.slice(0, maxPerCategory));
      hiddenCounts.set(cat, list.length - maxPerCategory);
    }
  }
  return { capped, hiddenCounts };
}

function v2PanelIdForElement(spec: DashboardV2Spec, elementKey: string): number | undefined {
  const elements = spec.elements;
  if (!isRecord(elements)) {
    return undefined;
  }
  const el = elements[elementKey];
  if (!isRecord(el) || el.kind !== 'Panel') {
    return undefined;
  }
  if (!isRecord(el.spec)) {
    return undefined;
  }
  return typeof el.spec.id === 'number' ? el.spec.id : undefined;
}

/** Panel ids for overlay highlight when the diff touches a panel and an id is available. */
export function getPanelIdsForHighlight(lhs: object, rhs: object, diffs: Diffs): number[] {
  const ids = new Set<number>();
  let v2Spec: DashboardV2Spec | null = null;
  if (isDashboardV2Spec(lhs)) {
    v2Spec = lhs;
  } else if (isDashboardV2Spec(rhs)) {
    v2Spec = rhs;
  }

  for (const group of Object.values(diffs)) {
    for (const diff of group) {
      const [a, b] = diff.path;
      if (a === 'panels' && b !== undefined && isNumericSegment(b)) {
        const idx = toNumber(b);
        const { id } = v1PanelAt(lhs, rhs, idx);
        if (id != null) {
          ids.add(id);
        }
      }
      if (v2Spec && a === 'elements' && b) {
        const pid = v2PanelIdForElement(v2Spec, b);
        if (pid != null) {
          ids.add(pid);
        }
      }
    }
  }
  return [...ids];
}
