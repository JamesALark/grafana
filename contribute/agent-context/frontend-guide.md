# Frontend Patterns

This document covers the TypeScript/React frontend patterns for `public/app/` and `packages/`. For detailed style rules, see the existing guides: [contribute/style-guides/frontend.md](../style-guides/frontend.md), [contribute/style-guides/redux.md](../style-guides/redux.md), [contribute/style-guides/styling.md](../style-guides/styling.md).

## Bootstrap Flow

The frontend starts in `public/app/app.ts`:

1. Registers singleton services on `@grafana/runtime` (e.g., `setBackendSrv`, `setDataSourceSrv`, `setLocationSrv`)
2. Initializes registries from `@grafana/data` (field editors, transformers, Monaco languages)
3. Sets up i18n via `@grafana/i18n`
4. Initializes OpenFeature for feature toggles
5. Mounts `AppWrapper` with `createRoot`

`AppWrapper` (in `public/app/AppWrapper.tsx`) wraps the app in providers:
- `<ThemeProvider>` with the Grafana theme
- Redux `<Provider>` with the configured store
- `<Router>` using `locationService.getHistory()`
- `<CompatRouter>` from `react-router-dom-v5-compat` for incremental v6 migration

## Feature Organization

Each domain feature lives in `public/app/features/<domain>/` and owns its UI, state, and API code:

```
public/app/features/<domain>/
├── components/       # React components
├── state/            # Redux slices, selectors, thunks
├── api/              # RTK Query APIs or fetch wrappers
├── routes.tsx        # Feature-specific route definitions (optional)
├── utils/            # Helpers
└── types.ts          # Feature-local types
```

There are ~55 feature directories. Major ones include: `dashboard`, `dashboard-scene`, `explore`, `alerting`, `datasources`, `plugins`, `browse-dashboards`, `connections`, `provisioning`, `admin`, `variables`, `templating`, `panel`.

The `dashboard` and `dashboard-scene` features coexist during migration to the scenes-based dashboard model (`@grafana/scenes`).

## State Management

### Redux Toolkit

The store is configured in `public/app/store/configureStore.ts`:

```typescript
export function configureStore(initialState?: Partial<StoreState>) {
  const store = reduxConfigureStore({
    reducer: createRootReducer(),
    middleware: (getDefaultMiddleware) =>
      getDefaultMiddleware({ thunk: true, serializableCheck: false, immutableCheck: false })
        .concat(
          listenerMiddleware.middleware,
          alertingApi.middleware,
          publicDashboardApi.middleware,
          browseDashboardsAPI.middleware,
          // ... more RTK Query middleware
          ...allApiClientMiddleware,
          ...extraMiddleware
        ),
  });
  setupListeners(store.dispatch);
  return store;
}
```

The root reducer in `public/app/core/reducers/root.ts` combines:
- Core reducers (nav, notifications)
- Feature reducers (dashboard, explore, datasources, users, variables, etc.)
- RTK Query API reducers (one per `createApi` instance via `[api.reducerPath]: api.reducer`)

Typed hooks are in `public/app/types/store.ts`: `useDispatch`, `useSelector`, `createAsyncThunk`, `ThunkResult`.

### RTK Query

Data fetching uses RTK Query with `createApi`. The pattern:
- Define an API with `createApi({ reducerPath, baseQuery, endpoints })` 
- Add its `.middleware` and `.reducer` to `configureStore.ts`
- Use generated hooks (`useGetXQuery`, `useMutateXMutation`) in components
- Generated API clients from `@grafana/api-clients` are also wired in

## Styling

All new UI code uses Emotion CSS-in-JS via the `useStyles2` hook from `@grafana/ui`:

```typescript
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { useStyles2 } from '@grafana/ui';

function MyComponent() {
  const styles = useStyles2(getStyles);
  return <div className={styles.wrapper}>...</div>;
}

const getStyles = (theme: GrafanaTheme2) => ({
  wrapper: css({
    padding: theme.spacing(2),
    background: theme.colors.background.primary,
    borderRadius: theme.shape.radius.default,
  }),
});
```

`useStyles2` memoizes the style factory per theme, so styles are recomputed only when the theme changes.

For detailed patterns, see [contribute/style-guides/styling.md](../style-guides/styling.md) and [contribute/style-guides/themes.md](../style-guides/themes.md).

## Routing

The app uses React Router v5 with a compatibility layer for v6 APIs:

- **Route definitions**: `public/app/routes/routes.tsx` exports `getAppRoutes()` returning `RouteDescriptor[]`
- **Code splitting**: Routes use `SafeDynamicImport(() => import(...))` with webpack chunk names
- **Feature routes**: Features like alerting, connections, plugins, and provisioning export their own route functions composed into the main route table
- **History**: `locationService` from `@grafana/runtime` wraps the browser history; use `locationService.push()` / `locationService.replace()` for programmatic navigation
- **v6 compat**: `useParams`, `Navigate`, and other v6 APIs are available via `react-router-dom-v5-compat`

Route-level access control uses `roles` callbacks that check permissions:

```typescript
{
  path: '/dashboard/new',
  roles: () => contextSrv.evaluatePermission([AccessControlAction.DashboardsCreate]),
  component: SafeDynamicImport(() => import('../features/dashboard/containers/DashboardPageProxy')),
}
```

## Shared Packages

| Package | Import | Purpose |
|---|---|---|
| `@grafana/data` | Data structures | Field/DataFrame model, registries (editors, transformers), theme types |
| `@grafana/ui` | Components | Component library, `useStyles2`, form elements, visualizations |
| `@grafana/runtime` | Services | `locationService`, `BackendSrv` setters, feature flags, plugin utils |
| `@grafana/schema` | Types | CUE-generated TypeScript types for dashboard, panel, query schemas |
| `@grafana/scenes` | Framework | Scene-based dashboard rendering framework |
| `@grafana/i18n` | i18n | Internationalization utilities |
| `@grafana/api-clients` | API | Generated RTK Query API clients |

Packages are Yarn workspaces under `packages/grafana-*/`. The app imports them by name (e.g., `@grafana/ui`), not by relative path.

## Internationalization

The app uses `i18next` / `react-i18next`. Translation keys are extracted with `make i18n-extract`. Use the `Trans` component or `t()` function for translatable strings. See `public/app/core/internationalization/` for setup.
