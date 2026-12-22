# BatchLine — Open Agentic Production Desk & `oaw-action-check` Auditor

**BatchLine** is a static **Open Agentic Website (MVP Profile 0.3)** running 100% in the visitor's browser with zero backend and zero per-token hosting cost.

While demonstrated on an independent artisan bakery, **its architecture generalizes directly to any regulated multi-line small production or hospitality kitchen** (commissaries, ghost kitchens, allergen-sensitive prep rooms, craft roasteries, or small food plants) that needs deterministic changeover scheduling, strict private cost isolation, human-confirmed irreversible writes, and safe cross-origin peer composition.

## Key Capabilities

1. **Deterministic Deck-Oven & Allergen Changeover Engine (Zero LLM Arithmetic)**
   - Plain JavaScript (`site/domain.js`) calculates proof/bake/cool windows, mixer loads, ingredient burn, and allergen wash-down transitions across Deck A (240°C steam hearth) and Deck B (190°C convection).
   - In a **same-order deterministic simulation** on the default shift (not measured shop-floor telemetry), allergen-grouped ordering reduces projected wash-down time from `135 min` (FIFO) to `0 min` before the `07:30` cutoff.
   - Fail-closed allergen policy: shared-floor items are never labeled allergen-free.

2. **4-Agent Least-Privilege Neuro SAN Graph + Cross-Origin Peer Composition**
   - Compiled from [`site/batchline_desk.hocon`](./site/batchline_desk.hocon) via official `build_network.mjs` and powered by unmodified Apache-2.0 `site/runtime/`.
   - `kitchen_desk` (front, read-only triage) → `capacity_scheduler` (deterministic planning + undoable staging writes), `allergen_guard` (fail-closed changeover audit + consented cross-origin delegation to **AdditiveAtlas**), and `commit_clerk` (isolated holder of `irreversible` actions with `expectedVersion` optimistic locking, human confirmation dialog, and Web Crypto SHA-256 hash-chained receipts).
   - **External Peer Safety Guard**: Cross-origin regulatory replies from `AdditiveAtlas` are treated as **unverified external hints** — never legal clearance. Any statutory citation, effective-date, or jurisdiction mismatch (e.g., California AB 2316 synthetic food dyes vs. AB 418 / E171) is surfaced for human supervisor verification against primary statutes.

3. **Private Margin Vault (`sly_data` Boundary)**
   - Ingredient unit costs, wholesale margin floors, and internal notes stay in browser memory with an on-page Payload X-Ray. Receipt IDs and SHA-256 hashes traverse explicit allowlisted `sly_data` fields only (zero wildcards).

4. **Community Open-Source Tool (MIT): [`community_tool/oaw-action-check`](./community_tool/README.md)**
   - Zero-dependency Node 22+ CLI and browser-safe ES module auditing 8 action-contract security rules (`AC1`–`AC8`) that manifest-only checks miss, generating JSON, PR Markdown tables, and inline SVG badges.

## Local Run & Verification

```bash
# 1. Verify HOCON -> network JSON sync
node ref_agentic_web/skills/agentify-website/scripts/build_network.mjs site/batchline_desk.hocon --manifest site/agent-manifest.json --check

# 2. Run site & community_tool unit tests
node --test "site/tests/*.test.mjs"
node --test "community_tool/test/*.test.mjs"

# 3. Run MIT action-contract auditor
node community_tool/oaw-action-check.mjs site --badge community_tool/badge.svg

# 4. Serve locally & run Stage-1 conformance check
node ref_agentic_web/skills/agentify-website/scripts/serve_site.mjs site --port 8742 --open-as 127.0.0.1
node ref_agentic_web/conformance/check_site.mjs http://127.0.0.1:8742/ --local-site --scripted-only
```

## Deployment Notes

- **Cloudflare Pages (Recommended)**: Honors [`site/_headers`](./site/_headers) for CORS and `sandbox-worker.js` CSP automatically (`npx wrangler pages deploy site --project-name batchline-agentic-web`).
- **GitHub Pages**: [`site/.nojekyll`](./site/.nojekyll) is included so GitHub Pages serves `/.well-known/` cleanly alongside [`site/.well-known/agent-card.json`](./site/.well-known/agent-card.json).

## License

- Original code (`site/` excluding `site/runtime/`, plus `community_tool/`): **MIT License** ([`LICENSE`](./LICENSE)).
- Browser runtime (`site/runtime/`): **Unmodified Apache License 2.0** from `cognizant-ai-labs/agentic-web`.
