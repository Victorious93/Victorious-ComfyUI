# Victorious-ComfyUI — Development roadmap and handoff

**Status snapshot:** November 30, 2026 · **Project:** Victorious Framework · **Owner direction:** local-first creative studio, competitive with commercial character/media-generation products, while preserving upstream ComfyUI.

This is the continuation checklist for human contributors and coding agents. Read [AGENTS.md](AGENTS.md) before changing code, inspect current branch/PR state, and update this roadmap in each relevant PR. A merged feature is not necessarily production-ready. Never infer device verification from green CI.

## 1. Verified baseline

The following PRs were confirmed merged at the handoff. Their CI passed before merge according to the project history; PR #5's seven workflows and 14 jobs were rechecked directly at handoff.

| Repository / PR | Landed scope | Remaining validation |
|---|---|---|
| [Victorious-ComfyUI #1](https://github.com/Victorious93/Victorious-ComfyUI/pull/1) | Responsive image Studio, SD1.5/SDXL, profiles, LoRA, references, image-to-image, masks, upscaling, experimental PhotoMaker | Real checkpoints, browser interactions, image quality |
| [Victorious-ComfyUI #2](https://github.com/Victorious93/Victorious-ComfyUI/pull/2) | Optional typed authenticated HTTP MCP image service, persistent request ledger, scoped cancellation | Live Android/HTTPS/GPU |
| [Victorious-ComfyUI #3](https://github.com/Victorious93/Victorious-ComfyUI/pull/3) | Authenticated PNG download, job-specific filenames, SHA-256 response header, terminal-state reconciliation | Actual output transfer and device import |
| [Victorious-ComfyUI #4](https://github.com/Victorious93/Victorious-ComfyUI/pull/4) | Experimental Wan 2.2 TI2V 5B text/image-to-video, VP9 WebM output | Inference, encoding/playback, AMD resource measurement |
| [Victorious-ComfyUI #5](https://github.com/Victorious93/Victorious-ComfyUI/pull/5) | Read-only local model inventory, storage and hardware diagnostics | Browser and external-drive smoke tests |
| [VictorLinux #56](https://github.com/Victorious93/VictorLinux/pull/56) | Optional loopback Studio/editor links in Control Center | Installed fork, ISO boot, real GPU |
| [VictorBots #19](https://github.com/Victorious93/VictorBots/pull/19) | Owner-approved fixed image preset on existing PC runner | Manual installation, live GPU, phone artifact retrieval |

Baseline engine merge commit after PR #5: `15ccc2587b2a7fb5fb8a874e22cbb54e71e49883`. VictorLinux integration merge: `95e2db8ba083bb99d3d4360bca147e54b3761d30`. VictorBots integration merge: `703b410d2ff13820665f62c64a950caee5fac0f4`. Recheck newer changes instead of treating these SHAs as the latest indefinitely.

### Important source locations

- `app/victorious_studio/index.html`, `studio.js`: simplified Studio, graph builders, shared job status, model discovery and UI.
- `server.py`: Studio routes and host-only inventory endpoint; original editor remains at `/`.
- `app/victorious_model_inventory.py`: bounded read-only storage scan.
- `script_examples/victorious_media_mcp.py`: optional separate media service, not a new core inference engine.
- `tests/victorious_studio_graph.test.cjs`, `tests/test_victorious_media_mcp.py`, `tests/test_victorious_model_inventory.py`: focused regressions.
- `.github/workflows/victorious-studio-ci.yml`: dedicated Studio checks; keep all upstream checks.
- [Studio manual](docs/victorious-studio.md) and [MCP setup](docs/victorious-media-mcp.md).
- VictorBots: `pc-runner/comfyui_preset.py`, `test_comfyui_preset.py`, existing runner config and approval system.
- VictorLinux: existing Images tab and optional upstream ComfyUI pack. Do not confuse the new launch links with a bundled fork installation.

## 2. Priority backlog

Status meanings: **landed** = merged; **partial** = some implementation exists, not complete; **pending** = not implemented in the known baseline; **verification required** = code exists but real runtime testing is missing. All items below are unfinished unless explicitly checked.

### P0 — Release blockers and reliability

- [ ] Add real browser end-to-end tests with a controlled fixture server: asset discovery, generation, polling, errors, cancel, missing models, image/video previews and mobile layout.
- [ ] Restore Studio job tracking after reload/restart. Persist request IDs before dispatch; do not resubmit ambiguous requests. Show pending, running, completed, cancelled, failed and unknown separately.
- [ ] Harden media bridge: per-client identity and revocation, per-job authorization, rate limits, bounded requests and downloads, explicit owner reconciliation of unknown/reserved jobs, operational logging without secrets or prompt leaks. Current one-token service is single-owner and one-active-job, not multi-tenant.
- [ ] Verify actual TLS trust, Android approval, cancellation and download using the existing MCP client. Add transport/integration tests; do not expose raw ComfyUI remotely.
- [ ] Audit output and reference access, path traversal, symlink/TOCTOU risks, stale history, oversized payloads, malformed inputs and dependency trust. Confirm integrity checking on the receiving client, not just presence of a checksum header.
- [ ] Measure CPU, system RAM, VRAM, disk use, job latency and output quality on real hardware. Test low-memory failures and recovery. CI alone does not prove this.
- [ ] Inspect all open PRs and fix genuine failures, never disable tests or bypass protection.

### P1 — Model management and installation

- [ ] **Verified downloads:** design an optional owner-initiated downloader, outside core inference logic. Respect AGENTS.md's network restrictions: only explicitly authorized requested artifacts; no telemetry or background updates. Maintain trusted source, pinned revision, license, expected bytes and digest provenance. If no trusted digest is available, label it unverified; never invent hashes.
- [ ] Provide resumable partial downloads, cancellation, integrity validation before atomic installation, sufficient disk-space checks and safe filename/redirect rules. No arbitrary remote client URLs or unrestricted write paths.
- [ ] Add clear storage selection using the existing extra-model-paths configuration. Support mounted external SSD/HDD/USB, missing/unmounted drives, duplicate roots and partial inventory. No auto-formatting or privileged mounting.
- [ ] Detect architecture and supported precision from safe metadata where possible. Distinguish a matching filename from verified model compatibility. Report incomplete model bundles and missing nodes.
- [ ] Add hardware-aware presets with conservative settings, actual runtime measurements and user-overridable recommendations. Reuse ComfyUI memory management; do not promise model fit from disk sizes alone.
- [ ] Build a pinned VictorLinux optional pack of the fork, with reproducible dependency setup, verified build source and offline launch. Preserve the existing SD image generator and upstream compatibility. Test both live USB and installed OS.

### P1 — Character and Photo Studio

- [ ] Replace browser-only character metadata with an opt-in server-side library, migrations, backups, import/export and explicit deletion semantics. Isolate profiles and assets between authorized users; retain local mode.
- [ ] Add multiple reference images, tags, reusable appearance/prompt presets, versioned LoRA/checkpoint associations and safe asset selection.
- [ ] Validate PhotoMaker v1 on compatible SDXL; add other compatible identity-conditioning workflows only after inspecting actual nodes and model licenses. Do not describe image-to-image as guaranteed identity preservation.
- [ ] Add interactive mask brush, preview, undo, automatic segmentation where compatible, outpainting, background replacement, pose/expression control, clothing/virtual try-on, upscaling and before/after comparison. Preserve original assets and make changes explicit.
- [ ] Add generation presets, seeds, batch variations, galleries, metadata, reusable workflows and quality tests. Identity similarity and generation quality require real tests.
- [ ] Design a consent/rights-aware reference workflow and local privacy controls. Do not silently publish or transmit personal images.

### P1 — Android and fleet media workflow

- [ ] DroidCommand-AI: native media panel for paired service discovery/configuration, authorized generation, job states, cancellation, secure binary download, hash verification and user-selected local save/share. Reuse encrypted credential vault, existing MCP tool approval, bot scopes and audit. Existing helper-bot MCP path is text-only and does not download media automatically; Pilot/Forge do not currently expose MCP tools.
- [ ] VictorBots: dynamic typed prompts and approved character/model presets using the same media protocol. Preserve existing fixed commands. No arbitrary shell/graph/path/URL input; do not auto-approve side effects. Add per-bot permission and job limits, artifact verification, controlled batch jobs and cancellation.
- [ ] File-Manager: explicit per-user folder access, Android document-provider/URI based reference selection and generated artifact import. No blanket file grants or arbitrary server file reads.
- [ ] Victorious Mesh: reuse private connectivity; verify pairing, HTTPS, certificate validation and disconnect/reconnect. No public raw ComfyUI exposure or automatic port forwarding.
- [ ] Victorious Browser, VictorSuite, VictorLaunch: optional UI shortcuts or approved local commands only if their existing integration APIs support them. Inspect repos before implementation.
- [ ] Register the PC service in the fleet roster/status documentation. The Android APK manifest/F-Droid feed must not claim a PC service is an APK. Update fleet distribution only once an actual signed Android component/release exists; never invent signing pins or assets.

### P2 — Video Studio

- [ ] Validate current Wan 2.2 TI2V 5B text/image-to-video and native VP9 export on real GPU. Current conservative defaults: 480x288, 17 frames, 16 fps; not a guaranteed hardware fit.
- [ ] Add LTX and additional Wan workflows using native nodes and verified model bundles, with resource limits and clear unsupported configurations. Verify each model family separately.
- [ ] Add motion/camera presets, character continuity, storyboard and shot chaining, first/last frames, interpolation, video upscaling, trimming and supported export formats.
- [ ] Add audio tracks, lip sync and talking-avatar workflows after consent and model verification; never claim the current silent video workflow includes these.
- [ ] Extend typed media service to video jobs and bounded streaming/range-aware artifact retrieval; maintain permissions and integrity verification. Current remote output is limited to PNG, 16 MiB.

### P2 — Training Center and Voice Studio

- [ ] Select a compatible separately maintained LoRA training backend; verify AMD support, license and dependency versions. Do not embed training concerns into core inference loaders.
- [ ] Prepare local datasets with explicit asset authorization, deduplication, captions, resolution controls, validation split, training settings, resource estimates and preview.
- [ ] Implement queued/cancellable training, progress, logs, checkpoints, resume and safe LoRA export into the model library. Test training and inference compatibility separately.
- [ ] Add local TTS/voice selection, optional authorized voice profiles, audio editing and export, speech/video alignment and lip sync. Verify model sources and licenses; no unauthorized voice cloning or automatic external uploads.

### P3 — Product polish and release

- [ ] Reorganize the expanding Studio into clear Image, Character, Photo, Video, Voice, Training, Models, Jobs and Settings views; responsive dark fleet theme, keyboard access, screen-reader labels, meaningful errors and non-blocking progress.
- [ ] Add user-selectable project/output locations, persistent galleries and metadata, offline workflow presets, export/import and storage cleanup with confirmation.
- [ ] Improve packaging, dependency pinning, update/rollback procedures, upstream sync strategy, license/NOTICE and branding without removing upstream attribution.
- [ ] Publish reproducible install instructions and release artifacts only when verified. Add offline smoke test, security checklist, measured hardware matrix, screenshots and complete user manual.
- [ ] Maintain this file and the fleet roster as work lands; document partial functionality rather than presenting it as complete.

## 3. Known limitations and decisions

- Original ComfyUI editor and native inference remain the engine. The simplified Studio is a separate interface; do not rewrite or fork unrelated model loaders for branding.
- Character profiles are browser-local, unencrypted metadata, not cross-device synchronized. Uploaded references stay on the server after profile deletion. PhotoMaker is experimental, not a tested guarantee of identity.
- Model inventory is read-only, loopback-only by direct-peer check, cached and bounded. It skips symlinked entries; root paths are not returned. Reverse proxies must not expose this host diagnostic. File size is not a memory-fit measurement.
- Media bridge requires manual configuration and a compatible trusted HTTPS setup for remote use. It is single-owner with a shared bearer token. Old jobs without unique artifact binding stay local. Remote files depend on retained upstream history/output.
- VictorBots uses an owner-defined fixed preset; dynamic phone prompts are currently supported only through the separate MCP image bridge. Its installer does not yet install the helper.
- No physical GPU, real phone, external-drive or release-grade end-to-end sign-off is recorded in this handoff. Prior hardware context: Ryzen 5 5600X, RX 6800 XT (16 GiB VRAM), last reported 8 GiB system RAM and 2 TB external HDD. Re-detect actual hardware before testing; RAM may have changed. No performance claims without measurement.

## 4. Testing and merge gates

Run from repository root with the upstream supported Python environment and Node installed:

```sh
node --check app/victorious_studio/studio.js
node --test tests/victorious_studio_graph.test.cjs
python -m py_compile server.py script_examples/victorious_media_mcp.py app/victorious_model_inventory.py
python tests/test_victorious_media_mcp.py -v
python tests/test_victorious_model_inventory.py -v
```

Use the existing upstream workflow and test commands for full lint, execution, unit and launch checks. Start locally using the documented installation and `python main.py --offline --listen 127.0.0.1 --port 8188`; visit `http://127.0.0.1:8188/victorious-studio/` and `http://127.0.0.1:8188/`. See manuals for actual weights and steps.

**Owner merge requirement:** latest PR head must have real CI runs, all applicable workflows and individual jobs successful, no unresolved conflicts, no failed or pending checks, and GitHub must confirm mergeability. No missing-check assumptions, no bypassing protection, no disabling tests to turn CI green. Recheck head SHA before merge. Distinguish green CI from GPU/device verification.

## 5. Resume instructions

Start from the latest default branch, inspect current PRs and existing code, then choose one bounded backlog task. Prefer P0 reliability and P1 model/download work next; run independent tasks in separate focused PRs where possible. Keep optional integrations standalone and reuse existing fleet security boundaries. Record exact files, commits, PRs, test results, and what remains unverified. Update this roadmap with evidence, not estimated completion percentages.

Do not create duplicate repos, conflicting APIs, fabricated packages, test results, releases or model hashes. Do not change signing keys or enable cloud fallback without explicit owner direction. Follow upstream AGENTS.md and keep the core offline.
