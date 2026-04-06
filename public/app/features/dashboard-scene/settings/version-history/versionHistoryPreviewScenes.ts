import { cloneDeep } from 'lodash';

import { Spec as DashboardV2Spec } from '@grafana/schema/apis/dashboard.grafana.app/v2';
import { isRecord } from 'app/core/utils/isRecord';
import { AnnoKeyEmbedded, AnnoKeyFolder, ObjectMeta } from 'app/features/apiserver/types';
import { dashboardAPIVersionResolver } from 'app/features/dashboard/api/DashboardAPIVersionResolver';
import { DashboardWithAccessInfo } from 'app/features/dashboard/api/types';
import { isDashboardV2Spec } from 'app/features/dashboard/api/utils';
import { transformSaveModelSchemaV2ToScene } from 'app/features/dashboard-scene/serialization/transformSaveModelSchemaV2ToScene';
import { transformSaveModelToScene } from 'app/features/dashboard-scene/serialization/transformSaveModelToScene';
import { DashboardDataDTO, DashboardDTO, DashboardMeta } from 'app/types/dashboard';

import { DashboardScene } from '../../scene/DashboardScene';

function previewMetaForUid(uid: string, version: number): DashboardMeta {
  return {
    canSave: false,
    canEdit: false,
    canDelete: false,
    canShare: false,
    canStar: false,
    canAdmin: false,
    showSettings: false,
    isEmbedded: true,
    version,
    folderUid: '',
  };
}

function v2Metadata(uid: string, version: number): ObjectMeta {
  return {
    name: uid,
    generation: version,
    resourceVersion: `preview-${version}`,
    creationTimestamp: new Date().toISOString(),
    annotations: {
      [AnnoKeyEmbedded]: 'true',
      [AnnoKeyFolder]: '',
    },
  };
}

function v2DtoFromSpec(uid: string, version: number, spec: DashboardV2Spec): DashboardWithAccessInfo<DashboardV2Spec> {
  const merged = cloneDeep(spec);

  return {
    kind: 'DashboardWithAccessInfo',
    apiVersion: `dashboard.grafana.app/${dashboardAPIVersionResolver.getV2()}`,
    metadata: v2Metadata(uid, version),
    spec: merged,
    access: {
      canEdit: false,
      canSave: false,
      canDelete: false,
      canShare: false,
      canStar: false,
      canAdmin: false,
    },
  };
}

function isV1DashboardData(value: unknown): value is DashboardDataDTO {
  return isRecord(value) && typeof value.title === 'string';
}

/**
 * Build a read-only dashboard scene from version history payload for side-by-side preview.
 * Returns null if the payload cannot be rendered (caller shows diff-only fallback).
 */
export function buildVersionPreviewScene(
  uid: string,
  version: number,
  data: object
): DashboardScene | null {
  try {
    const dataCopy = cloneDeep(data);
    if (isDashboardV2Spec(dataCopy)) {
      const dto = v2DtoFromSpec(uid, version, dataCopy);
      const scene = transformSaveModelSchemaV2ToScene(dto);
      scene.setState({
        isEditing: false,
        meta: { ...scene.state.meta, isEmbedded: true, showSettings: false, canSave: false, canEdit: false },
      });
      return scene;
    }

    if (!isV1DashboardData(dataCopy)) {
      return null;
    }
    const dash = dataCopy;
    dash.uid = uid;
    dash.version = version;

    const dto: DashboardDTO = {
      dashboard: dash,
      meta: previewMetaForUid(uid, version),
    };

    const scene = transformSaveModelToScene(dto);
    scene.setState({
      isEditing: false,
      meta: { ...scene.state.meta, isEmbedded: true, showSettings: false, canSave: false, canEdit: false },
    });
    return scene;
  } catch {
    return null;
  }
}
