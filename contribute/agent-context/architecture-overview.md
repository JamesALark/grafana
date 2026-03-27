# Architecture Overview

Grafana is a monitoring and observability platform built as a monorepo: Go backend, TypeScript/React frontend, shared npm packages, and standalone App SDK apps compiled together.

## Monorepo Layout

```
grafana/
├── pkg/                  # Go backend (main module)
│   ├── api/              # HTTP handlers and route registration
│   ├── services/         # Business logic by domain (~73 packages)
│   ├── server/           # Server lifecycle and Wire DI composition root
│   ├── tsdb/             # Built-in time-series datasource backends
│   ├── plugins/          # Plugin loader and runtime (own go.mod)
│   ├── infra/            # Cross-cutting: db, log, metrics, tracing, httpclient
│   ├── middleware/        # HTTP middleware
│   ├── setting/           # Configuration management (INI-based)
│   ├── apiserver/         # K8s-style generic REST/registry (own go.mod)
│   ├── storage/           # Unified storage (SQL, KV, search)
│   └── registry/          # API and app registration for the apiserver
├── apps/                  # Standalone App SDK modules (dashboard, folder, alerting, ...)
├── public/app/            # Frontend application
│   ├── core/              # Shell: chrome, config, nav, shared reducers
│   ├── features/          # Domain features (dashboard, explore, alerting, ...)
│   ├── plugins/           # Built-in panel and datasource plugins (Yarn workspaces)
│   ├── store/             # Redux store configuration
│   ├── routes/            # Central route table
│   └── types/             # App-level TypeScript types
├── packages/              # Published @grafana/* npm packages
│   ├── grafana-data/      # Data structures, registries, field model
│   ├── grafana-ui/        # Component library, theming, useStyles2
│   ├── grafana-runtime/   # Runtime services (locationService, BackendSrv setters)
│   └── grafana-schema/    # CUE-generated TypeScript types
├── kinds/                 # CUE schema definitions (dashboard kind)
├── conf/                  # Default and sample configuration files
├── docs/                  # Published Hugo-style documentation
└── contribute/            # Contributor guides, style guides, architecture docs
```

## Request Lifecycle

```mermaid
flowchart LR
    Browser["Browser"]
    WebpackDev["Webpack Dev Server\n(yarn start)"]
    Backend["Go Backend\n(make run)"]
    Router["pkg/web Router"]
    Middleware["Middleware Chain\n(auth, tracing, CSRF)"]
    APIHandler["pkg/api Handler"]
    ServiceLayer["pkg/services/*"]
    DB["Database\n(SQLite/Postgres/MySQL)"]
    PluginClient["plugins.Client"]
    TSDBBackend["pkg/tsdb/*\nBackend"]
    ExternalPlugin["External Plugin\n(gRPC)"]

    Browser -->|"HTTP / fetch"| Backend
    Browser -.->|"dev proxy"| WebpackDev -.-> Backend
    Backend --> Router --> Middleware --> APIHandler
    APIHandler --> ServiceLayer --> DB
    APIHandler -->|"query requests"| PluginClient
    PluginClient --> TSDBBackend
    PluginClient -->|"gRPC"| ExternalPlugin
```

In development, `yarn start` runs a webpack dev server that the Go backend proxies to for frontend assets. The backend serves both the API and the frontend.

## Key Architectural Boundaries

### Backend Layers

| Layer | Location | Responsibility |
|---|---|---|
| HTTP transport | `pkg/api/`, `pkg/middleware/` | Route registration, request parsing, response encoding, auth middleware |
| Domain logic | `pkg/services/<domain>/` | Business rules, validation, orchestration. **Never in API handlers.** |
| Infrastructure | `pkg/infra/` | Database access (`db.DB`), HTTP clients, logging, metrics, caching |
| Plugin runtime | `pkg/plugins/`, `pkg/tsdb/` | Plugin loading, backend query execution |
| API server | `pkg/apiserver/`, `pkg/registry/` | K8s-style versioned resource APIs |

### Frontend Layers

| Layer | Location | Responsibility |
|---|---|---|
| Shell / chrome | `public/app/core/` | App chrome, navigation, shared components, config |
| Features | `public/app/features/<domain>/` | Domain-specific UI, state, and API calls |
| Shared packages | `packages/grafana-*` | Reusable data model, components, runtime services |
| Plugins | `public/app/plugins/` | Built-in datasource and panel plugin frontends |

## Dependency Injection (Wire)

The backend uses [Google Wire](https://github.com/google/wire) for compile-time dependency injection.

- **Composition root**: `pkg/server/wire.go` (build-tagged `wireinject`) defines provider sets and injector functions (`Initialize`, `InitializeForTest`, `InitializeForCLI`, etc.)
- **Generated output**: `pkg/server/wire_gen.go` (auto-generated, do not edit by hand)
- **OSS vs Enterprise**: Build-tagged files like `pkg/server/wireexts_oss.go` add platform-specific providers
- **Service registration**: Each service package exports a `Provide*` constructor and often a `WireSet` value

After changing any Wire provider or adding a new service, run `make gen-go` to regenerate `wire_gen.go`.

## The K8s-Style API Transition

Grafana is migrating from legacy REST endpoints (`pkg/api/`) toward Kubernetes-inspired resource APIs:

```mermaid
flowchart TB
    subgraph legacy ["Legacy Path"]
        LegacyHTTP["pkg/api/ handlers"]
        LegacyService["pkg/services/*"]
        SQLStore["pkg/services/sqlstore"]
    end

    subgraph k8s ["K8s-Style Path"]
        AppSDK["apps/* (App SDK modules)"]
        APIServer["pkg/apiserver/ (generic registry)"]
        UnifiedStorage["pkg/storage/unified/"]
        Registry["pkg/registry/apis/ + apps/"]
    end

    LegacyHTTP --> LegacyService --> SQLStore
    AppSDK --> Registry --> APIServer --> UnifiedStorage
    SQLStore -.->|"dual-write migration"| UnifiedStorage
```

- **Legacy**: Handlers in `pkg/api/` call service interfaces in `pkg/services/`, which use `sqlstore` or `infra/db`
- **New**: App SDK apps in `apps/` define CUE schemas and generate K8s-style API types registered via `pkg/registry/`; storage uses `pkg/storage/unified/` with optional dual-write from legacy
- **Both coexist**: Many resources are served by both paths during transition. Feature toggles gate the migration.

See [contribute/architecture/k8s-inspired-backend-arch.md](../architecture/k8s-inspired-backend-arch.md) for the full design document.

## Frontend-Backend Connection

The frontend communicates with the backend through `BackendSrv` (set via `@grafana/runtime`), which wraps `fetch` with auth headers, request queuing, and error handling. RTK Query APIs also use this under the hood.

See [contribute/architecture/frontend-data-requests.md](../architecture/frontend-data-requests.md) for details on request cancellation and queuing.
