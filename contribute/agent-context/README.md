# Agent Context Documentation

This directory provides structured codebase context for AI agents working in the Grafana repository. It bridges the gap between the high-level [AGENTS.md](../../AGENTS.md) (commands, quick architecture table) and the human-oriented [contribute/](../) guides (style guides, PR process).

Read the file that matches what you need to do. If you are unsure, start with the task-routing table below.

## Task Routing

| I need to... | Read this |
|---|---|
| Understand the overall codebase structure | [architecture-overview.md](architecture-overview.md) |
| Add or modify a Go service, handler, or migration | [backend-guide.md](backend-guide.md) |
| Add or modify a React feature, route, or Redux state | [frontend-guide.md](frontend-guide.md) |
| Work on a datasource, panel, or app plugin | [plugin-system.md](plugin-system.md) |
| Work with CUE schemas, App SDK apps, or the K8s API layer | [data-model-and-apis.md](data-model-and-apis.md) |
| Write or run tests, understand CI, or run codegen | [testing-and-ci.md](testing-and-ci.md) |
| Follow a step-by-step recipe for a common change | [common-tasks.md](common-tasks.md) |

## Related Documentation

These existing docs are authoritative for their topics. Do not duplicate their content; reference them instead.

| Document | Scope |
|---|---|
| [AGENTS.md](../../AGENTS.md) | Quick-reference commands, architecture tables, Cursor Cloud setup |
| [contribute/developer-guide.md](../developer-guide.md) | Full local development setup, tooling, troubleshooting |
| [contribute/backend/](../backend/) | Go style guide, services, database, errors, instrumentation |
| [contribute/style-guides/](../style-guides/) | Frontend style, testing, styling, Redux, themes, a11y, Playwright |
| [contribute/architecture/](../architecture/) | Frontend data requests, K8s-inspired backend architecture |
| [docs/AGENTS.md](../../docs/AGENTS.md) | Writing published documentation under `docs/` |
| [public/app/features/alerting/unified/AGENTS.md](../../public/app/features/alerting/unified/AGENTS.md) | Alerting frontend patterns, RTK Query, RBAC |
