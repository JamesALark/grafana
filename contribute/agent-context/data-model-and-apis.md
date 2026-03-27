# Data Models and API Layer

Grafana is transitioning from legacy REST endpoints to Kubernetes-inspired resource APIs. This document covers the data model definitions (CUE schemas), the App SDK pattern, unified storage, and the API server layer.

For the full design rationale, see [contribute/architecture/k8s-inspired-backend-arch.md](../architecture/k8s-inspired-backend-arch.md).

## CUE Schemas

CUE definitions in `kinds/` are the canonical source of truth for Grafana's core data models. Code generation produces both Go types and TypeScript types.

Key files:
- `kinds/dashboard/dashboard_kind.cue` -- Dashboard kind schema (spec fields, panel layout, variables)
- `kinds/gen.go` -- Codegen driver using the `codejen` pipeline

The codegen pipeline emits:
- Go types under `apps/dashboard/pkg/apis/dashboard/`
- TypeScript types in `packages/grafana-schema/` (importable as `@grafana/schema`)

Run `make gen-cue` after changing any `.cue` file under `kinds/`.

## App SDK Pattern

Grafana's newer resources are built as standalone App SDK modules under `apps/`. Each app:

1. Has its own `go.mod` (part of the `go.work` workspace)
2. Defines CUE kinds under `kinds/`
3. Generates K8s-style API types (deepcopy, clients, OpenAPI)
4. Provides a manifest for registration with the Grafana runtime

### Directory Structure

```
apps/<name>/
├── go.mod                       # Standalone module
├── Makefile                     # generate, test targets
├── kinds/
│   ├── <name>.cue               # Kind spec in CUE
│   ├── manifest.cue             # App manifest
│   └── cue.mod/                 # CUE module metadata
└── pkg/
    └── apis/
        └── <name>/
            ├── v1beta1/         # API version package
            │   ├── register.go  # GROUP, VERSION, RESOURCE constants
            │   ├── types.go     # Hand-written adjunct types
            │   └── *_gen.go     # Generated types, codecs
            └── manifestdata/
                └── *_manifest.go  # Generated ManifestData
```

### Example: `apps/folder/`

- `apps/folder/kinds/folder.cue` defines the `Folder` kind with `spec.title` and selectable fields
- `apps/folder/pkg/apis/folder/v1beta1/register.go` declares `GROUP = "folder.grafana.app"`, `VERSION = "v1beta1"`, `RESOURCE = "folders"`
- The generated manifest registers the app in embedded or remote API server mode

### Available Apps

`apps/` contains: `advisor`, `alerting/` (sub-apps: `rules`, `notifications`, `historian`, `alertenrichment`), `annotation`, `collections`, `correlations`, `dashboard`, `dashvalidator`, `example`, `folder`, `iam`, `live`, `logsdrilldown`, `playlist`, `plugins`, `preferences`, `provisioning`, `quotas`, `scope`, `secret`, `shorturl`.

Run `make gen-apps` to regenerate all app codegen. Individual apps have their own `Makefile` with a `generate` target.

## Dashboard Model

The dashboard is Grafana's most complex data model, with multiple API versions coexisting during migration:

| Version | Location | Status |
|---|---|---|
| `v0alpha1` | `apps/dashboard/pkg/apis/dashboard/v0alpha1/` | Legacy schema wrapper |
| `v1` | `apps/dashboard/pkg/apis/dashboard/v1/` | Current stable |
| `v1beta1` | `apps/dashboard/pkg/apis/dashboard/v1beta1/` | Beta |
| `v2alpha1` | `apps/dashboard/pkg/apis/dashboard/v2alpha1/` | Next-gen (layouts, `PanelKind`, `VizConfigKind`) |
| `v2beta1` | `apps/dashboard/pkg/apis/dashboard/v2beta1/` | Next-gen beta |

The dashboard manifest in `apps/dashboard/pkg/apis/dashboard_manifest.go` embeds JSON Schemas for all versions.

Migration and conversion logic lives in `apps/dashboard/pkg/migration/`.

## API Server

`pkg/apiserver/` wraps Kubernetes `apiserver` libraries to provide a versioned, resource-oriented API layer inside Grafana:

| Component | Location | Purpose |
|---|---|---|
| REST storage interface | `pkg/apiserver/rest/storage.go` | Grafana's `Storage` interface (Getter, Lister, CreaterUpdater, etc.) |
| Generic registry | `pkg/apiserver/registry/generic/` | Wraps `k8s.io/apiserver/pkg/registry/generic` |
| Dual writer | `pkg/apiserver/rest/dualwriter.go` | REST-level dual write during storage migration |
| Request filters | `pkg/apiserver/endpoints/filters/` | Tracing, accept headers, path rewriting |

### Registration

Resources are registered with the API server through:
- `pkg/registry/apis/` -- Registers resource API groups (datasource, IAM, secrets, etc.)
- `pkg/registry/apps/` -- Registers App SDK apps
- `pkg/registry/backgroundsvcs/` -- Registers background services

These registries are included in the Wire provider sets in `pkg/server/wire.go`.

## Unified Storage

`pkg/storage/unified/` provides a SQL-backed storage layer compatible with the Kubernetes storage interface:

| Component | Location | Purpose |
|---|---|---|
| API store | `pkg/storage/unified/apistore/store.go` | Implements `k8s.io/apiserver/pkg/storage.Interface` |
| SQL backend | `pkg/storage/unified/sql/` | SQL templates, dialect adapters, pagination |
| Resource server | `pkg/storage/unified/resource/` | gRPC resource server, events, protobuf |
| Migrations | `pkg/storage/unified/migrations/` | Schema migrations for unified storage tables |

### Dual-Write Transition

`pkg/storage/legacysql/dualwrite/` manages the transition from legacy `sqlstore` to unified storage. The migration mode is controlled by feature toggles and configuration, allowing resources to be read/written from both stores during transition.

## Legacy HTTP API

The legacy REST API still serves most traffic:
- Handlers in `pkg/api/` (route registration in `pkg/api/api.go`)
- Swagger spec at `public/api-merged.json`
- Alerting-specific specs under `pkg/services/ngalert/api/tooling/`
- OpenAPI snapshots for K8s-style APIs in `pkg/tests/apis/openapi_snapshots/`

To regenerate API specs: `make swagger-gen` (Swagger 2.0), `make openapi3-gen` (OpenAPI 3).
