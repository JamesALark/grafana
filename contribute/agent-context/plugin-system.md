# Plugin System

Grafana's plugin system supports three plugin types (datasource, panel, app), each with a frontend module and an optional backend component. Built-in plugins ship with Grafana; external plugins are installed separately.

## Plugin Types

| Type | Frontend entry | Backend | Purpose |
|---|---|---|---|
| Datasource | `DataSourcePlugin` from `@grafana/data` | Optional (Go via plugin SDK) | Connects to data backends, executes queries |
| Panel | `PanelPlugin` from `@grafana/data` | None | Renders visualizations from query results |
| App | `AppPlugin` from `@grafana/data` | Optional | Bundles pages, datasources, panels into a cohesive experience |

## Plugin Model (Backend)

The core `Plugin` struct is in `pkg/plugins/plugins.go`:

```go
type Plugin struct {
    JSONData                        // parsed plugin.json
    FS           FS                 // plugin filesystem
    Class        Class              // core, bundled, or external
    Signature    SignatureStatus
    Module       string             // SystemJS module path
    BaseURL      string
    client       backendplugin.Plugin
    // ...
}
```

`JSONData` holds everything from `plugin.json`: type, id, name, capabilities (`metrics`, `alerting`, `backend`, `annotations`), routes, RBAC roles, dependencies, etc.

## Loading Pipeline

Plugin loading is orchestrated by `pkg/plugins/manager/loader/loader.go` through sequential stages:

```mermaid
flowchart LR
    Discover["Discover\n(scan paths)"] --> Bootstrap["Bootstrap\n(parse plugin.json)"] --> Validate["Validate\n(signatures, deps)"] --> Initialize["Initialize\n(register, start backends)"]
```

Each stage is composed of configurable steps under `pkg/plugins/manager/pipeline/`. The pipeline supports different configurations for core vs external plugins.

Errors during loading are tracked via `pluginerrs.ErrorTracker` rather than failing the entire startup.

## Frontend Plugin Pattern

### Datasource Plugin

Entry file: `module.ts` (or `module.tsx`)

```typescript
import { DataSourcePlugin } from '@grafana/data';
import { ConfigEditor } from './ConfigEditor';
import { QueryEditor } from './QueryEditor';
import { MyDatasource } from './datasource';

export const plugin = new DataSourcePlugin(MyDatasource)
  .setConfigEditor(ConfigEditor)
  .setQueryEditor(QueryEditor);
```

Example: `public/app/plugins/datasource/loki/module.ts`

### Panel Plugin

```typescript
import { PanelPlugin } from '@grafana/data';
import { MyPanel } from './MyPanel';
import { Options, FieldConfig } from './panelcfg.gen';

export const plugin = new PanelPlugin<Options, FieldConfig>(MyPanel)
  .useFieldConfig({ /* field config extensions */ })
  .setPanelOptions(builder => { /* options builder */ })
  .setSuggestionsSupplier(new MySuggestions());
```

Example: `public/app/plugins/panel/timeseries/module.tsx`

### plugin.json

Every plugin has a `plugin.json` manifest declaring its metadata:

```json
{
  "type": "datasource",
  "name": "Prometheus",
  "id": "prometheus",
  "metrics": true,
  "alerting": true,
  "annotations": true,
  "backend": true,
  "routes": [{ "path": "api/v1/*", "url": "{{ .JsonData.httpUrl }}" }],
  "dependencies": { "grafanaDependency": ">=10.0.0" }
}
```

## Backend Plugin Pattern

Backend plugins implement handlers from `github.com/grafana/grafana-plugin-sdk-go/backend`:

| Handler | Purpose |
|---|---|
| `QueryDataHandler` | Execute data queries, return data frames |
| `CheckHealthHandler` | Health check endpoint |
| `CallResourceHandler` | Custom HTTP resource endpoints |
| `StreamHandler` | Live streaming data |

Built-in datasource backends live in `pkg/tsdb/<datasource>/` (e.g., `pkg/tsdb/prometheus/`, `pkg/tsdb/loki/`). Each implements `QueryData` and maps results to data frames.

## Query Execution Path

```mermaid
flowchart TB
    HTTPReq["POST /api/ds/query"]
    QueryService["pkg/services/query\nQueryData()"]
    ExprService["pkg/expr\n(expressions/math)"]
    PluginClient["plugins.Client\nQueryData()"]
    CoreTSDB["pkg/tsdb/*\n(built-in backends)"]
    ExternalGRPC["External Plugin\n(gRPC process)"]

    HTTPReq --> QueryService
    QueryService -->|"expression queries"| ExprService
    QueryService -->|"datasource queries"| PluginClient
    PluginClient -->|"core plugin"| CoreTSDB
    PluginClient -->|"external plugin"| ExternalGRPC
    ExprService -->|"fetches data from"| PluginClient
```

The central query orchestrator is `pkg/services/query/query.go`. It:
1. Parses the mixed-datasource request
2. Routes expression queries to `pkg/expr/`
3. Routes datasource queries through `plugins.Client.QueryData`
4. The plugin client dispatches to either in-process `pkg/tsdb/*` backends or external gRPC plugin processes

## Built-in Plugins as Workspaces

Built-in plugins under `public/app/plugins/datasource/*/` and `public/app/plugins/panel/*/` are Yarn workspaces. Some require separate build steps:

```bash
yarn workspace @grafana-plugins/<name> dev    # Dev build with watch
yarn workspace @grafana-plugins/<name> build  # Production build
```

Plugins that require separate builds: `azuremonitor`, `cloud-monitoring`, `grafana-postgresql-datasource`, `loki`, `tempo`, `jaeger`, `mysql`, `parca`, `zipkin`, `grafana-pyroscope-datasource`, `grafana-testdata-datasource`.

## Key Files

| File | Purpose |
|---|---|
| `pkg/plugins/plugins.go` | `Plugin` struct and `JSONData` model |
| `pkg/plugins/manager/loader/loader.go` | Loading pipeline orchestration |
| `pkg/plugins/manager/pipeline/` | Pipeline stage implementations |
| `pkg/services/pluginsintegration/` | Wire adapters, plugin context, store |
| `pkg/services/query/query.go` | Central query orchestrator |
| `pkg/tsdb/` | Built-in datasource backend implementations |
| `public/app/plugins/datasource/` | Built-in datasource plugin frontends |
| `public/app/plugins/panel/` | Built-in panel plugin frontends |
