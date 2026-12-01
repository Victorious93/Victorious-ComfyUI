import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location(
    "victorious_model_inventory",
    Path(__file__).resolve().parents[1] / "app" / "victorious_model_inventory.py",
)
inventory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inventory)


class InventoryTests(unittest.TestCase):
    def test_nested_weights_and_storage(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "nested").mkdir()
            (root / "nested" / "model.safetensors").write_bytes(b"1234")
            (root / "other.CKPT").write_bytes(b"123")
            (root / "readme.txt").write_text("ignored")
            (root / ".hidden.safetensors").write_bytes(b"ignored")
            result = inventory.scan_root(root, {".safetensors", ".ckpt"})
            self.assertTrue(result["available"])
            self.assertGreater(result["total_bytes"], 0)
            self.assertGreaterEqual(result["free_bytes"], 0)
            self.assertEqual(result["models"], [
                {"name": "nested/model.safetensors", "bytes": 4},
                {"name": "other.CKPT", "bytes": 3},
            ])
            self.assertFalse(result["partial"])

    def test_missing_root_and_category_allowlist(self):
        with tempfile.TemporaryDirectory() as folder:
            missing = Path(folder) / "missing"
            config = {"checkpoints": ([missing], {".ckpt"}),
                      "private": ([folder], {".txt"})}
            result = inventory.inventory(config)
            categories = {c["name"]: c for c in result["categories"]}
            self.assertNotIn("private", categories)
            root = categories["checkpoints"]["roots"][0]
            self.assertFalse(root["available"])
            self.assertIsNone(root["free_bytes"])
            self.assertEqual(root["index"], 1)
            self.assertNotIn(str(folder), str(result))

    def test_bounded_scan(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for i in range(4):
                (root / ("%d.safetensors" % i)).write_bytes(b"x")
            result = inventory.scan_root(root, {".safetensors"}, model_limit=2)
            self.assertTrue(result["partial"])
            self.assertEqual(len(result["models"]), 2)
            result = inventory.scan_root(root, {".safetensors"}, entry_limit=1)
            self.assertTrue(result["partial"])
            self.assertLessEqual(len(result["models"]), 1)

    def test_symlink_entries_not_followed(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder) / "models"
            root.mkdir()
            outside = Path(folder) / "private.safetensors"
            outside.write_bytes(b"private")
            try:
                (root / "alias.safetensors").symlink_to(outside)
                (root / "cycle").symlink_to(root, target_is_directory=True)
            except OSError:
                self.skipTest("symlinks unavailable")
            result = inventory.scan_root(root, {".safetensors"})
            self.assertTrue(result["partial"])
            self.assertEqual(result["models"], [])

    def test_root_limit(self):
        with tempfile.TemporaryDirectory() as folder:
            config = {"loras": ([folder] * (inventory.MAX_ROOTS + 1), {".safetensors"})}
            result = next(c for c in inventory.inventory(config)["categories"] if c["name"] == "loras")
            self.assertTrue(result["partial"])
            self.assertEqual(len(result["roots"]), inventory.MAX_ROOTS)


if __name__ == "__main__":
    unittest.main()
