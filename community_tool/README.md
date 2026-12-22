# oaw-action-check

Zero-dependency MIT CLI and browser-safe ES module that audits Open Agentic Web (MVP Profile 0.3) sites for action-contract flaws that file-only manifest checks miss, and generates a crisp self-contained SVG status badge.

## What it checks (AC1–AC8)

| Code | Rule | Why it matters |
| --- | --- | --- |
| `AC1` | Closed HTTPS `peer_policy` | Rejects wildcard or plain-HTTP origins in `allowed_peers`. |
| `AC2` | Reachable front agent & finite `max_steps` | Prevents runaway loops and broken front-agent wiring. |
| `AC3` | Explicit `sly_data` allowlists | Blocks `true` and `"*"` forwarding across agent boundaries. |
| `AC4` | Every `agentTools` entry wired | Catches dead manifest actions no agent can invoke. |
| `AC5` | Strict `inputSchema` bounds | Enforces `additionalProperties: false`, `maxLength`, `maximum`, and `maxItems`. |
| `AC6` | Optimistic lock + specialist isolation | Requires `expectedVersion` / `idempotencyKey` on `irreversible` actions and flags front-agent exposure. |
| `AC7` | Bridge write safety | Blocks `write` / `irreversible` bridge actions shared with `callerOrigins: ["*"]` or missing `confirmsInWindow: true`. |
| `AC8` | `sly_data` canary leak check | Executes zero-arg read actions with a private canary and verifies zero leakage into model-visible JSON. |

## Usage

Requires Node.js 22+ and zero npm packages.

```bash
# Run against any Open Agentic Web site folder
node oaw-action-check.mjs ../site --badge badge.svg

# CI JSON or PR Markdown output
node oaw-action-check.mjs ../site --json
node oaw-action-check.mjs ../site --markdown

# Run unit tests
node --test "test/*.test.mjs"
```

## Browser / Programmatic Usage

Import `oaw-action-check-core.mjs` directly (no Node built-ins used):

```js
import { auditContracts, renderBadgeSvg } from "./oaw-action-check-core.mjs";

const report = auditContracts({ manifest, network, siteActions, bridgeActions, canaryChecks });
const svg = renderBadgeSvg(report);
```

## License

MIT — see [LICENSE](./LICENSE).
