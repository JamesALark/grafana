# Common Agent Task Recipes

Step-by-step recipes for the most common changes an agent would make in this codebase. Each recipe lists the files to touch and the commands to run.

## Add a New Backend Service

1. **Create the domain package** at `pkg/services/<domain>/<domain>.go`:
   - Define the service interface
   - Define request/response types and errors

2. **Create the implementation** at `pkg/services/<domain>/service/<domain>.go`:
   - Define a `Service` struct with dependencies as fields
   - Implement the interface methods
   - Export `ProvideService(dep1, dep2, ...) *Service` as a Wire constructor
   - Optionally export `var WireSet = wire.NewSet(ProvideService)`

3. **Register with Wire** in `pkg/server/wire.go`:
   - Import the service package
   - Add the provider to the appropriate `wire.NewSet` (usually `wireSet` or `wireBasicSet`)

4. **Regenerate Wire**: Run `make gen-go` then `make update-workspace`

5. **Write tests**: Add `*_test.go` next to the implementation with table-driven tests using `testify`

## Add a New HTTP API Endpoint

1. **Add the handler** in `pkg/api/` (either in an existing file for the domain or a new one):
   ```go
   func (hs *HTTPServer) MyHandler(c *contextmodel.ReqContext) response.Response {
       // parse request, call service, return response
       result, err := hs.myService.DoThing(c.Req.Context(), &input)
       if err != nil {
           return response.Error(http.StatusInternalServerError, "failed", err)
       }
       return response.JSON(http.StatusOK, result)
   }
   ```

2. **Register the route** in `pkg/api/api.go` inside `registerRoutes()`:
   ```go
   r.Group("/api/mythings", func(myRoute routing.RouteRegister) {
       myRoute.Get("/", authorize(ac.EvalPermission(ac.ActionMyThingsRead)), routing.Wrap(hs.GetMyThings))
       myRoute.Post("/", authorize(ac.EvalPermission(ac.ActionMyThingsCreate)), routing.Wrap(hs.CreateMyThing))
   }, reqSignedIn)
   ```

3. **Add access control actions** if needed: Define constants in `pkg/services/accesscontrol/` and register roles

4. **Add tests** in `pkg/api/` following the existing scenario-based HTTP test patterns

5. **Update API specs**: Run `make swagger-gen` if the endpoint should appear in the Swagger docs

## Add a New Feature Toggle

1. **Edit** `pkg/services/featuremgmt/registry.go` -- add a new entry to `standardFeatureFlags`:
   ```go
   {
       Name:        "myNewFeature",
       Description: "Short description of what it enables",
       Stage:       FeatureStageExperimental,
       Owner:       grafanaMySquad,
       Expression:  "false",
   },
   ```

2. **Run codegen**: `make gen-feature-toggles`

3. **Use in backend code**:
   ```go
   if features.IsEnabled(ctx, featuremgmt.FlagMyNewFeature) {
       // new behavior
   }
   ```

4. **Use in frontend code**:
   ```typescript
   import config from 'app/core/config';
   if (config.featureToggles.myNewFeature) {
       // new behavior
   }
   ```

## Add a Database Migration

1. **Create the migration function** in the appropriate file under `pkg/services/sqlstore/migrations/` (or a domain-specific migration package):
   ```go
   func addMyNewTableMigration(mg *Migrator) {
       mg.AddMigration("create my_table table", NewAddTableMigration(Table{
           Name: "my_table",
           Columns: []*Column{
               {Name: "id", Type: DB_BigInt, IsPrimaryKey: true, IsAutoIncrement: true},
               {Name: "name", Type: DB_NVarchar, Length: 255, Nullable: false},
               {Name: "created", Type: DB_DateTime, Nullable: false},
           },
       }))
       mg.AddMigration("add index my_table.name", NewAddIndexMigration(Table{Name: "my_table"}, &Index{
           Cols: []string{"name"}, Type: UniqueIndex,
       }))
   }
   ```

2. **Register it** in `pkg/services/sqlstore/migrations/migrations.go` inside `AddMigration()`:
   ```go
   addMyNewTableMigration(mg)
   ```

3. **Rules**:
   - Never modify a committed migration
   - Always add new migrations to change existing schemas
   - Do not gate migrations behind feature flags

4. **Test**: `make devenv sources=postgres_tests,mysql_tests` then `make test-go-integration-postgres`

## Add a New Frontend Feature Route

1. **Create the feature directory** at `public/app/features/<domain>/`:
   - Add the main page component
   - Add any state/API files

2. **Add the route** in `public/app/routes/routes.tsx` inside `getAppRoutes()`:
   ```typescript
   {
     path: '/my-feature',
     component: SafeDynamicImport(
       () => import(/* webpackChunkName: "MyFeaturePage" */ '../features/my-feature/MyFeaturePage')
     ),
   },
   ```

3. **Add access control** if needed:
   ```typescript
   {
     path: '/my-feature',
     roles: () => contextSrv.evaluatePermission([AccessControlAction.MyFeatureRead]),
     component: SafeDynamicImport(() => import('../features/my-feature/MyFeaturePage')),
   },
   ```

4. **Register navigation** if the feature should appear in the sidebar: Update the nav model configuration

## Add a New RTK Query API

1. **Create the API definition**:
   ```typescript
   import { createApi } from '@reduxjs/toolkit/query/react';
   import { backendSrvBaseQuery } from 'app/api/backendSrvBaseQuery';

   export const myFeatureApi = createApi({
     reducerPath: 'myFeatureApi',
     baseQuery: backendSrvBaseQuery(),
     endpoints: (builder) => ({
       getThings: builder.query<ThingsResponse, void>({
         url: '/api/mythings',
       }),
       createThing: builder.mutation<Thing, CreateThingRequest>({
         url: '/api/mythings',
         method: 'POST',
       }),
     }),
   });

   export const { useGetThingsQuery, useCreateThingMutation } = myFeatureApi;
   ```

2. **Register with the store** in `public/app/store/configureStore.ts`:
   - Import the API
   - Add `myFeatureApi.middleware` to the middleware chain
   
3. **Add the reducer** in `public/app/core/reducers/root.ts`:
   - Import the API
   - Add `[myFeatureApi.reducerPath]: myFeatureApi.reducer` to the reducer map

4. **Use in components**:
   ```typescript
   const { data, isLoading } = useGetThingsQuery();
   ```

## Modify a Built-in Plugin

1. **Locate the plugin** under `public/app/plugins/datasource/<name>/` or `public/app/plugins/panel/<name>/`

2. **Make changes** to the relevant files (component, datasource class, query editor, etc.)

3. **Build if it's a workspace plugin** (check if it has its own `package.json`):
   ```bash
   yarn workspace @grafana-plugins/<name> dev   # Dev with watch
   ```

4. **Test**: Add or update tests next to the changed files, run with:
   ```bash
   yarn jest --no-watch public/app/plugins/<type>/<name>/
   ```

## Add a New App SDK App

1. **Copy the example app** pattern from `apps/example/` or `apps/folder/`

2. **Define the CUE kind** under `apps/<name>/kinds/<name>.cue`

3. **Run codegen**: `make gen-apps`

4. **Implement any custom logic** (validators, mutators, reconcilers) in `apps/<name>/pkg/app/`

5. **Register** the app -- it will be picked up by `pkg/registry/apps/` through the generated manifest

6. **Update the Go workspace**: `make update-workspace`
