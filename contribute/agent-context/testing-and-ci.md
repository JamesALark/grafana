# Testing and CI

This document covers testing patterns, CI workflows, code generation, and linting. For detailed testing style guidance, see [contribute/style-guides/testing.md](../style-guides/testing.md). For E2E specifics, see [contribute/style-guides/e2e-playwright.md](../style-guides/e2e-playwright.md).

## Go Tests

Test files live next to the code they test as `*_test.go` (~1,700 files across `pkg/` and `apps/`).

### Running

```bash
go test -run TestName ./pkg/services/myservice/   # Specific test
make test-go-unit                                  # All unit tests (sharded in CI)
make test-go-integration                           # Integration tests (SQLite)
make test-go-integration-postgres                  # Postgres integration
make test-go-integration-mysql                     # MySQL integration
```

**Gotcha**: Some packages like `pkg/api/` have slow test compilation (~2 min) due to large dependency graphs. Prefer targeted `-run TestName` over running the full package.

### Patterns

- **`testify`**: Use `assert` for non-fatal checks, `require` for fatal ones
- **Table-driven tests**: Standard Go pattern with `tt` loop variable
- **Scenario-style HTTP tests**: Build an `HTTPServer` with fakes/mocks, call handlers, assert responses
- **Fakes over mocks**: The codebase prefers hand-written fakes (e.g., `FakeDataSourceService`) over generated mocks

Example structure:

```go
func TestMyService(t *testing.T) {
    t.Run("should do X when Y", func(t *testing.T) {
        svc := setupTestService(t)
        result, err := svc.DoSomething(context.Background(), &input)
        require.NoError(t, err)
        assert.Equal(t, expected, result)
    })
}
```

## Frontend Tests

Test files are co-located as `*.test.ts` / `*.test.tsx` (~2,000 files).

### Running

```bash
yarn jest --no-watch path/to/file.test.tsx   # Specific file (no watch mode)
yarn jest --no-watch -t "pattern"            # By name pattern
yarn test -u                                  # Update snapshots
```

**Gotcha**: `yarn test` includes `--watch` by default. Always use `yarn jest --no-watch` or add `--watchAll=false` for a single run.

### Patterns

- **React Testing Library**: `render`, `screen`, `userEvent` from `@testing-library/react`
- **Accessibility-first queries**: Prefer `getByRole`, `getByLabelText`, `getByText` over `getByTestId`
- **Setup helpers**: Common to define a `setup()` function that renders the component and returns query helpers
- **MSW for API mocking**: Mock Service Worker intercepts network requests in tests

Example structure:

```typescript
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

function setup(props = {}) {
  return render(<MyComponent {...defaultProps} {...props} />);
}

describe('MyComponent', () => {
  it('should render the title', () => {
    setup();
    expect(screen.getByRole('heading', { name: /my title/i })).toBeInTheDocument();
  });
});
```

## E2E Tests

E2E tests use Playwright, located in `e2e-playwright/`.

### Running

```bash
yarn e2e:playwright path/to/test.spec.ts     # Specific test
yarn e2e:playwright                           # All E2E tests
```

### Setup

- Config: `playwright.config.ts` at repo root
- Test harness: `@grafana/plugin-e2e` package
- Default URL: `http://localhost:3001`
- Auth setup: Playwright projects handle login/session state
- Storybook tests: Separate config at `playwright.storybook.config.ts`

The legacy Cypress-based E2E suite under `e2e/` is being phased out in favor of Playwright.

## CI Overview

CI runs via GitHub Actions in `.github/workflows/` (~86 workflow files).

### Key Workflows

| Workflow | File | Purpose |
|---|---|---|
| Backend unit tests | `backend-unit-tests.yml` | 8-way sharded `go test -short` |
| Frontend unit tests | `pr-frontend-unit-tests.yml` | Sharded Jest runs |
| Integration tests | `pr-test-integration.yml` | SQLite + other DB matrices |
| E2E tests | `pr-e2e-tests.yml` | Build + Playwright |
| Go lint | `go-lint.yml` | `gofmt` + golangci-lint |
| Frontend lint | `frontend-lint.yml` | ESLint + Prettier + TypeScript |
| Swagger gen | `alerting-swagger-gen.yml` | Alerting API spec generation |

### Change Detection

CI uses `.github/actions/change-detection` to skip jobs when file changes don't affect the relevant area (backend, frontend, E2E). This is why some jobs may not run on every PR.

### Sharding

- **Go**: `SHARD`/`SHARDS` env vars split test packages across 8 parallel runners via `scripts/ci/backend-tests/shard.sh`
- **Jest**: Frontend tests are also sharded across multiple runners

## Code Generation

Run the appropriate codegen command after making these changes:

| Change | Command | What It Generates |
|---|---|---|
| Wire provider (service init) | `make gen-go` | `pkg/server/wire_gen.go` |
| CUE schema (`kinds/`) | `make gen-cue` | Go + TS types |
| Feature toggle (`registry.go`) | `make gen-feature-toggles` | `toggles_gen.go`, `.json`, `.csv` |
| App SDK app | `make gen-apps` | API types, manifests, codecs |
| OpenAPI / Swagger | `make swagger-gen` | `public/api-merged.json` |
| Protobuf | `make protobuf` | Go protobuf stubs |
| i18n strings | `make i18n-extract` | Locale JSON files |
| Go workspace | `make update-workspace` | `go.work` entries |
| CUE v2 kinds | `make gen-cuev2` | Under `kindsv2/` |

Always run `make update-workspace` after `make gen-go` if new Go modules were added.

## Linting

### Go

```bash
make lint-go        # Full golangci-lint run
make lint-go-diff   # Only changed files (faster for PRs)
make gofmt          # Format check
```

Config: `.golangci.yml` (15-minute timeout, linters include errcheck, gosec, staticcheck, revive, depguard rules).

### Frontend

```bash
yarn lint           # ESLint
yarn lint:fix       # ESLint with auto-fix
yarn prettier:write # Format all files
yarn typecheck      # TypeScript type checking
```

Config: `eslint.config.js` (flat config with `@grafana/eslint-config`, plugins for React, Jest, testing-library, jsx-a11y, Emotion, i18n).

### Pre-commit Hooks

`lefthook.yml` runs on staged files:
- ESLint + Prettier on staged `.ts`/`.tsx`/`.js`
- Prettier on staged `.json`/`.scss`/`.md`
- `gofmt` on staged `.go` files
- `make fix-cue` on staged CUE files

Install with `make lefthook-install`.
