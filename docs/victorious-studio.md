# Victorious-ComfyUI Studio (first development milestone)

Studio is a lightweight, local-first image-generation page, served by the existing ComfyUI process. It does not replace the upstream frontend or require a separate Node.js build.

## Run

Use the repository's existing installation instructions and GPU-specific PyTorch installation. With a compatible SD 1.5 or SDXL all-in-one checkpoint installed in the configured checkpoints folder:

```sh
python main.py --offline
```

Open http://127.0.0.1:8188/victorious-studio/ in a modern browser. The original editor remains at http://127.0.0.1:8188/.

Choose a compatible checkpoint, enter a prompt, set resolution and generation settings, and select Generate image. Studio uses the existing prompt queue and saves images through SaveImage in the configured output directory. Click a result to view its full image. Cancellation is scoped to the Studio job ID.

Checkpoint discovery does not identify model architectures; use the advanced editor for split models, FLUX, video and other incompatible workflows. Start with batch size 1 and modest resolution on RAM-constrained machines. The hardware summary is informational, not a guarantee that a model fits.

## Character Studio

1. Select an installed SD 1.5 or SDXL all-in-one checkpoint.
2. Open Character and reference settings. Enter a profile name and reusable appearance description. The description is prepended to the scene prompt at generation time.
3. Optionally select an installed, compatible trained LoRA and choose its strength. Checkpoint/LoRA compatibility is not automatically inferred.
4. Optionally select an existing input image or explicitly upload a PNG/JPEG. Uploads are decoded, resized to at most 2048 pixels on the longest side, and re-encoded as PNG before transfer to the local ComfyUI server. Files above 10 MiB and images above 24 megapixels are rejected by the Studio.
5. Save the profile. Select it later to restore the description, LoRA, strength, reference filename and denoise settings. Choose No saved profile to start a new one.
6. Enter a scene prompt and generate. Reference mode uses LoadImage, ImageScale, VAEEncode and KSampler, requires batch size 1, and center-crops to the selected resolution. Lower denoise generally preserves more of the source image.

Profiles are stored as unencrypted browser local storage (up to 100 profiles), scoped to the server origin and browser profile. They do not sync between browsers or devices. Deleting a profile does not delete server input images; manage those separately. Generation outputs can contain prompts and filenames as workflow metadata. Use only references and trained models you are authorized to use.

LoRA support can reuse existing trained identities; it does not train new LoRAs or guarantee identity consistency. Image-to-image editing is not an identity embedding or face-conditioning pipeline. Dedicated identity conditioning and training remain future work.

### Additional smoke tests

- Save, reload, edit and delete a profile; confirm deletion leaves input files intact.
- Refresh with a missing LoRA/reference; confirm generation rejects the missing asset rather than silently dropping it.
- Upload a valid PNG/JPEG and reject an oversized or undecodable file.
- Generate using a known compatible LoRA, reference image, and both together; inspect the graph, output and VRAM use.
- Confirm text-only generation still works and reference mode rejects batches above one.

## Photo Studio

### Masked edits

Select the reference image, choose Image-to-image editing, and select a matching black-and-white mask from the server input directory. The mask must share the original reference dimensions and framing; Studio does not automatically validate that correspondence. White areas are regenerated, black areas are composited back from the resized original. Both images are center-cropped to the output dimensions. Start at denoise 1 for a replacement, or experiment with lower values. The workflow uses VAEEncodeForInpaint and ImageCompositeMasked; it targets compatible SD 1.5/SDXL checkpoint workflows and not all specialist inpaint checkpoints.

Masks may be uploaded using the existing reference upload control, then selected as masks after restoring the original reference selection. No automatic segmentation, brush editor or outpainting is provided yet. Optional postprocessing affects the full composited image.

### PhotoMaker identity (experimental)

Install compatible PhotoMaker v1 weights in the configured photomaker model directory, select a compatible SDXL checkpoint and a single clear authorized portrait, choose PhotoMaker identity, and select the installed weights. Use a short prompt and batch size 1 without a mask. Studio adds the required photomaker token and uses the native PhotoMakerLoader and PhotoMakerEncode nodes on the positive conditioning path. This creates an empty latent rather than editing the reference. PhotoMaker's encoder has its own token and architecture limitations: the 180-character UI check is only a conservative length guard, not a tokenizer guarantee. No dedicated identity-strength slider or identity similarity guarantee is provided. Do not assume PhotoMaker v2 or SD 1.5 compatibility.

### Enhancement

Choose 2× Lanczos resize for conventional interpolation or select an installed AI upscaler from the discovered upscale_models list. AI upscalers use the selected model's native scale. Enhancement is applied after decoding and any mask compositing, and only the final enhanced image is saved by the Studio workflow. Large images and multiple models can exhaust system RAM or VRAM; begin with a small image and a batch of one.

The page discovers the needed nodes and model lists through object_info and rejects unavailable selections at submission time. It does not install dependencies or download weights automatically. Photo Studio selections are currently session settings, not saved in character profiles.

### Regression and runtime testing

With Node.js 18 or newer available for development, run:

```sh
node --test tests/victorious_studio_graph.test.cjs
```

This checks graph wiring and validation without needing GPU models. The runtime browser and model checks still require a configured ComfyUI installation: compare masked edits with the resized source; verify valid PhotoMaker conditioning on SDXL; check missing weights and incompatible settings; compare interpolated and learned-upscale output dimensions; and re-run ordinary text/image generation. Use a small batch to test memory behavior.

## Video Studio (experimental)

Video Studio supports native Wan 2.2 TI2V 5B text-to-video and image-to-video. Install the following compatible weights manually in the configured ComfyUI model directories:

| Directory | Expected filename |
|---|---|
| diffusion_models | wan2.2_ti2v_5B_fp16.safetensors |
| text_encoders | umt5_xxl_fp8_e4m3fn_scaled.safetensors |
| vae | wan2.2_vae.safetensors |

See the [official Wan 2.2 setup guide](https://docs.comfy.org/tutorials/video/wan/wan2_2) for the model sources. No weights are downloaded automatically. Filename discovery is not a compatibility or integrity check.

Refresh models, select the installed weights, enter a scene/motion prompt and optionally select an input image (upload it with the existing reference control). The workflow uses the native Wan22ImageToVideoLatent node, a Wan text encoder, 5B diffusion model, ModelSamplingSD3, KSampler, VAEDecode and SaveWEBM. The initial sampling preset uses shift 8, CFG 5, uni_pc/simple and 20 steps. This is a development preset, not a verified optimal sampler.

Start with 480×288, 17 frames, 16 fps and a single video. Width and height are multiples of 32, frames are 4n+1, and the Studio bounds resolution, frame count, FPS and steps, with a combined limit of 832×480×49 frame-pixels. These are UI resource guards, not measured VRAM requirements. Start-image conditioning may center-crop the image. Increase settings only after successful local generation.

The existing shared queue, status polling and scoped cancellation are reused. Completed clips are saved as silent VP9 WebM files through the native SaveWEBM node, with a same-origin preview and open/save link. Playback FPS changes clip duration, not model frame interpolation. The browser and GPU must support the relevant decoding/encoding and inference dependencies. There is no audio generation, video upscaling, 14B, LTX or remote video API in this milestone. Advanced workflows remain available through the original editor.

### Verification

Run `node --test tests/victorious_studio_graph.test.cjs`. Graph tests cover both video modes, output connections and input bounds. Runtime checks still required: load all three models, generate a short text-only clip and a starting-image clip, play the exported WebM, confirm cancellation, check missing files and ensure ordinary image generation still works. Measure peak RAM/VRAM on the target GPU; no RX 6800 XT performance claims are made.

## Model Manager (read-only inventory)

The Model Manager panel lists installed model files and sizes by category and configured search root. Select a category, then filter by filename. Select Refresh model inventory to request a snapshot from the host PC. The response is cached for up to 30 seconds and scans are serialized; it is not an instant live filesystem monitor.

The inventory reports free and total space for each available configured root, including external disks already configured with ComfyUI's extra model paths. Root numbers are 1-based in ComfyUI's configured search order for that category. Absolute storage paths are not returned. A missing or inaccessible root is not silently treated as the system disk. Different roots can reside on the same volume; do not add their reported capacities together.

To use a different storage drive, mount it and configure the appropriate model directories using ComfyUI's existing `extra_model_paths.yaml.example` and `--extra-model-paths-config` mechanism. Restart the server and refresh the Studio. The Model Manager never mounts disks, creates directories, changes configuration, moves files or downloads weights.

The scanner reports up to eight roots per category, 2,000 directory entries and 200 model files per root, with a depth limit of eight. Hidden entries and symlinked entries are not traversed; large or symlink-heavy libraries may therefore report partial results even when upstream model selectors find additional weights. The configured root itself may refer to an owner-selected storage location. Inventory is a metadata-only diagnostic, not a model integrity or architectural compatibility check. It is restricted to direct loopback requests; do not reverse-proxy this endpoint to untrusted clients.

The memory guide uses the existing system stats response. It reports current available RAM and accelerator memory and suggests conservative starting workloads. File sizes are not a measure of peak inference memory, and the guide makes no guarantee that a model will fit. Actual requirements depend on model architecture, precision, resolution, batch size, video frame count and runtime configuration.

Regression tests: `python tests/test_victorious_model_inventory.py -v`. Test cases cover missing roots, category allowlisting, file metadata, scan bounds and symlink isolation. Verify real external-drive and browser behavior on the host before relying on the diagnostics. Verified model downloads, hash verification and automated storage selection remain separate future work.

## Security and limitations

No new dependencies, cloud services, telemetry, or external network requests are introduced by the Studio page. The Studio inherits the existing server's network trust model; it does not add authentication or multi-user isolation. Keep ComfyUI bound to loopback unless a properly authenticated and authorized gateway is configured. Do not expose the raw server publicly.

This milestone tracks one job per browser page. Refreshing or closing the page loses the page's active job tracking, but does not cancel generation. Use the advanced editor to inspect its queue and history. On an ambiguous submission failure, inspect the queue before retrying.

## Smoke test

1. Start the server and confirm both the Studio and original node editor load.
2. Verify missing checkpoints disable generation and installed checkpoints are selectable.
3. Generate one image using a known compatible checkpoint, 512x512, batch 1 and fixed seed; confirm the output file and preview.
4. Submit a job and cancel it, separately testing queued and running states. Verify unrelated jobs are not interrupted.
5. Interrupt the connection while polling and restore it; confirm Studio retries status without resubmitting.
6. Verify errors are shown for incompatible checkpoints and failed execution.
7. Check keyboard navigation and narrow-screen layout.

## Next milestones

- Server-side character library, validated identity workflows and LoRA training.
- Interactive mask editing, outpainting, pose control and background segmentation.
- Model-aware workflow presets, local model management and memory-aware guidance.
- Video workflows and optional training integrations.
- Authenticated fleet integration with VictorLinux, DroidCommand-AI, VictorBots and Victorious Mesh.

GPU/browser end-to-end smoke tests remain required before release.
