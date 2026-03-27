# Backend Patterns

This document covers the Go backend patterns you need to follow when making changes in `pkg/`. For Go style rules, see [contribute/backend/style-guide.md](../backend/style-guide.md). For the service layer design philosophy, see [contribute/backend/services.md](../backend/services.md).

## Service Pattern

Backend domain logic lives in `pkg/services/<domain>/`. There are ~73 service packages. Each follows a consistent structure:

```
pkg/services/<domain>/
├── <domain>.go          # Interface definition + models + errors
├── service/
│   └── <domain>.go      # Implementation (Service struct, ProvideService)
├── database/            # Optional: DB-specific implementation
└── api/                 # Optional: Domain-specific API handlers
```

**Interface at package root**: The domain package defines the service interface and data types. Other packages depend on this interface, never on the implementation.

Example from `pkg/services/datasources/datasources.go`:

```go
type DataSourceService interface {
    GetDataSource(ctx context.Context, query *GetDataSourceQuery) (*DataSource, error)
    AddDataSource(ctx context.Context, cmd *AddDataSourceCommand) (*DataSource, error)
    DeleteDataSource(ctx context.Context, cmd *DeleteDataSourceCommand) error
    UpdateDataSource(ctx context.Context, cmd *UpdateDataSourceCommand) (*DataSource, error)
    // ...
}
```

**Implementation in subpackage**: The concrete `Service` struct lives in `service/` (or `database/`), receives dependencies through its constructor, and exports a `ProvideService` function for Wire:

```go
func ProvideService(
    db db.DB,
    secretsService secrets.Service,
    features featuremgmt.FeatureToggles,
    ac accesscontrol.AccessControl,
    // ...
) *Service {
    return &Service{db: db, secretsService: secretsService, ...}
}
```

**Wire registration**: Service packages export a `WireSet` (e.g., `var WireSet = wire.NewSet(ProvideService)`) included from `pkg/server/wire.go`. After adding or changing a provider, run `make gen-go`.

## HTTP Handler Pattern

HTTP handlers live in `pkg/api/`. The central type is `HTTPServer`, which holds injected references to all services it needs.

**Route registration** happens in `pkg/api/api.go` inside `registerRoutes()`:

```go
func (hs *HTTPServer) registerRoutes() {
    reqSignedIn := middleware.ReqSignedIn
    reqGrafanaAdmin := middleware.ReqGrafanaAdmin
    authorize := ac.Middleware(hs.AccessControl)
    quota := middleware.Quota(hs.QuotaService)

    r := hs.RouteRegister

    r.Group("/api/datasources", func(datasourceRoute routing.RouteRegister) {
        // ...
        datasourceRoute.Get("/", authorize(ac.EvalPermission(...)), routing.Wrap(hs.GetDataSources))
        datasourceRoute.Post("/", authorize(ac.EvalPermission(...)), quota(...), routing.Wrap(hs.AddDataSource))
    }, reqSignedIn)
}
```

Key patterns:
- Middleware helpers: `reqSignedIn`, `reqGrafanaAdmin`, `reqOrgAdmin` for role checks
- `authorize(ac.EvalPermission(...))` for fine-grained RBAC
- `quota(...)` for quota enforcement
- `routing.Wrap(handler)` adapts handler signatures
- Handlers receive `*contextmodel.ReqContext` and return `response.Response`

**Handler files** are organized by domain: `datasources.go`, `dashboard.go`, `user.go`, etc., all within `pkg/api/`.

## Database Access

Database access uses `pkg/infra/db.DB`, a facade over XORM. For patterns and guidelines, see [contribute/backend/database.md](../backend/database.md).

Key files:
- `pkg/infra/db/db.go` -- `DB` interface (transactions, raw SQL)
- `pkg/services/sqlstore/sqlstore.go` -- `SQLStore` implementation, runs migrations on startup
- `pkg/services/sqlstore/migrator/migrator.go` -- Migration engine

### Migrations

Migrations are Go-registered operations, not raw SQL files. They are registered in `pkg/services/sqlstore/migrations/migrations.go`:

```go
func (oss *OSSMigrations) AddMigration(mg *Migrator) {
    addUserMigrations(mg)
    addDashboardMigration(mg)
    addDataSourceMigration(mg)
    accesscontrol.AddMigration(mg)
    // ... many more
}
```

Rules from the migration guide comment in that file:
1. Never change a migration that is committed and pushed to main
2. Always add new migrations to change or undo previous ones
3. Do not put migrations behind feature flags

To test migrations: `make devenv sources=postgres_tests,mysql_tests` then `make test-go-integration-postgres`.

## Configuration

Grafana uses INI-based configuration layered as: `conf/defaults.ini` (shipped defaults) -> `conf/custom.ini` (local overrides).

- `pkg/setting/setting.go` defines the `Cfg` struct with typed fields for every setting
- `Cfg.Raw` (`*ini.File`) provides access to any `[section]` / `key` pair
- Feature toggles are read from `[feature_toggles]` in the INI file

To add a new config option: add a field to `Cfg`, read it in the appropriate `load*` method in `pkg/setting/`, and document the default in `conf/defaults.ini`.

## Feature Toggles

Feature flags are defined in `pkg/services/featuremgmt/registry.go` as entries in the `standardFeatureFlags` slice:

```go
var standardFeatureFlags = []FeatureFlag{
    {
        Name:        "myNewFeature",
        Description: "Short description of the feature",
        Stage:       FeatureStageExperimental,
        Owner:       grafanaMySquad,
        Expression:  "false",
    },
    // ...
}
```

Workflow:
1. Add or edit an entry in `registry.go`
2. Run `make gen-feature-toggles` (generates `toggles_gen.go`, `toggles_gen.json`, `toggles_gen.csv`)
3. Use the toggle in backend code: `features.IsEnabled(ctx, featuremgmt.FlagMyNewFeature)`
4. Use in frontend via `config.featureToggles.myNewFeature`

Stages: `FeatureStageExperimental` -> `FeatureStagePrivatePreview` -> `FeatureStagePublicPreview` -> `FeatureStageGeneralAvailability` -> `FeatureStageDeprecated`.

Set `FrontendOnly: true` if the flag is only evaluated client-side.

## Access Control (RBAC)

Authorization is managed by `pkg/services/accesscontrol/`. The pattern:
- Define actions and scopes as constants (e.g., `accesscontrol.ActionDatasourcesRead`)
- Use `ac.EvalPermission(action, scope)` in route middleware
- Fixed roles are registered at startup via `accesscontrol.RoleRegistry`

For the authentication side (who the user is), see `pkg/services/auth/` (token service, JWT) and `pkg/services/authn/` (authentication service).
