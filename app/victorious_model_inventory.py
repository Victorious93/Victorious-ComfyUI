"""Bounded read-only inventory of owner-configured model directories."""
import os
import shutil
import stat

CATEGORIES = ("checkpoints", "diffusion_models", "text_encoders", "vae", "loras",
              "controlnet", "upscale_models", "photomaker", "clip_vision",
              "frame_interpolation", "audio_encoders")
MAX_ROOTS = 8
MAX_ENTRIES = 2000
MAX_MODELS = 200
MAX_DEPTH = 8


def scan_root(path, extensions, entry_limit=MAX_ENTRIES, model_limit=MAX_MODELS):
    result = {"available": False, "free_bytes": None, "total_bytes": None,
              "models": [], "partial": False, "errors": 0}
    if not os.path.isdir(path):
        return result
    result["available"] = True
    try:
        usage = shutil.disk_usage(path)
        result.update(free_bytes=usage.free, total_bytes=usage.total)
    except OSError:
        result["errors"] += 1

    # Do not descend through directory symlinks, follow file symlinks, or open model contents.
    # The configured root itself may be a symlink to a user-selected storage location.
    stack = [(path, 0)]
    visited = 0
    while stack:
        directory, depth = stack.pop()
        try:
            with os.scandir(directory) as entries:
                for entry in entries:
                    visited += 1
                    if visited > entry_limit:
                        result["partial"] = True
                        return result
                    if entry.name.startswith("."):
                        continue
                    try:
                        if entry.is_symlink():
                            result["partial"] = True
                            continue
                        if entry.is_dir(follow_symlinks=False):
                            if depth < MAX_DEPTH:
                                stack.append((entry.path, depth + 1))
                            else:
                                result["partial"] = True
                            continue
                        if os.path.splitext(entry.name)[1].lower() not in extensions:
                            continue
                        info = entry.stat(follow_symlinks=False)
                        if not stat.S_ISREG(info.st_mode):
                            continue
                        if len(result["models"]) >= model_limit:
                            result["partial"] = True
                            return result
                        result["models"].append({
                            "name": os.path.relpath(entry.path, path).replace(os.sep, "/"),
                            "bytes": info.st_size,
                        })
                    except OSError:
                        result["errors"] += 1
        except OSError:
            result["errors"] += 1
    result["models"].sort(key=lambda item: item["name"].casefold())
    return result


def inventory(config):
    """Only fixed categories and configured roots; no caller-supplied paths."""
    categories = []
    for name in CATEGORIES:
        paths, extensions = config.get(name, ([], set()))
        roots = []
        for index, path in enumerate(paths[:MAX_ROOTS]):
            info = scan_root(path, extensions)
            info["index"] = index + 1
            roots.append(info)
        categories.append({"name": name, "roots": roots, "partial": len(paths) > MAX_ROOTS})
    return {"categories": categories, "limits": {"roots_per_category": MAX_ROOTS,
            "entries_per_root": MAX_ENTRIES, "models_per_root": MAX_MODELS,
            "depth": MAX_DEPTH}}
