# CLAUDE.md — Victorious-ComfyUI

Victorious-ComfyUI is the Victorious Fleet fork of [Comfy-Org/ComfyUI](https://github.com/Comfy-Org/ComfyUI). It adds a local-first creative **Studio** on top of the unchanged ComfyUI engine and editor.

## Read first

1. [AGENTS.md](AGENTS.md): upstream's engineering rules (small changes, few dependencies, architecture boundaries, no network access you weren't asked for). They bind Victorious work too.
2. [DEVELOPMENT-ROADMAP.md](DEVELOPMENT-ROADMAP.md): the Victorious handoff and backlog. It lists what landed, what still needs real-hardware checks, and the P0 to P2 work. Update it in every PR that changes Victorious scope.
3. [docs/victorious-studio.md](docs/victorious-studio.md) and [docs/victorious-media-mcp.md](docs/victorious-media-mcp.md): the user-facing manuals.

## Where Victorious code lives

- `app/victorious_studio/` (`index.html`, `studio.js`): the Studio UI and graph builders. The original editor stays at `/`.
- `server.py`: Studio routes and the host-only model inventory endpoint.
- `app/victorious_model_inventory.py`: bounded, read-only storage scan.
- `script_examples/victorious_media_mcp.py`: optional, separate, authenticated media service for the fleet. Single owner and one active job; not multi-tenant.
- Tests: `tests/victorious_studio_graph.test.cjs`, `tests/test_victorious_media_mcp.py`, `tests/test_victorious_model_inventory.py`.
- CI: `.github/workflows/victorious-studio-ci.yml`, on top of every upstream workflow.

Keep Victorious code out of `comfy/`, which upstream keeps for model and inference code.

## Rules for this fork

- Keep every upstream check. Skipped on the fork so far, each guarded by `if: github.repository == 'Comfy-Org/ComfyUI'`: the CLA Assistant (PR #6), Check AI Co-Authors (PR #10), and two jobs that only work inside Comfy-Org, Detect Unreviewed Merge (needs their SOC 2 token) and the weekly api.comfy.org stub generator (config not in the tree).
- Never expose raw ComfyUI to the network. Remote access goes through the authenticated media service over the fleet's private connectivity.
- Green CI does not mean it works on a GPU. Mark anything not run on real hardware as unverified, as the roadmap does.
- No model weights, outputs or personal reference images in the repo.
- Sync upstream in its own PR (PR #8 is the example).

## Inherited check to know about

Upstream's **Check AI Co-Authors** workflow (`.github/scripts/check-ai-co-authors.sh`) fails a PR whose commits carry an AI co-author trailer or an AI agent's commit email. It exists to keep agent PRs out of upstream. Whether to keep it on this fork is the owner's call, the same way the CLA check was handled.

## Build and test

`pip install -r requirements.txt`, then `python main.py`. The Victorious checks that `victorious-studio-ci.yml` runs (Python 3.12, Node 22):

```sh
node --check app/victorious_studio/studio.js
node --test tests/victorious_studio_graph.test.cjs
python -m py_compile server.py script_examples/victorious_media_mcp.py app/victorious_model_inventory.py
python tests/test_victorious_media_mcp.py -v
python tests/test_victorious_model_inventory.py -v
```

*Victorious Framework*
