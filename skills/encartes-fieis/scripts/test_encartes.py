"""Behavioral tests with tiny synthetic fixtures; no generation calls or real jobs."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from PIL import Image, ImageDraw

SCRIPT = Path(__file__).with_name("encartes.py")
LAYERS = Path(__file__).with_name("camadas.py")
FORMATS = {"story": (1080, 1920), "post": (1080, 1350), "square": (1080, 1080),
           "a4": (2480, 3508), "tv": (1920, 1080)}


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="encartes-test-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.incoming = self.root / "entrada com espaços"
        self.incoming.mkdir()
        self.output = self.incoming / "saida"
        self.original = self.incoming / "campanha-ação.png"
        Image.new("RGB", (120, 160), "red").save(self.original)
        self.background = self.root / "background.png"
        Image.new("RGB", (240, 320), "orange").save(self.background)
        self.seal = self.root / "seal.png"
        image = Image.new("RGBA", (100, 80), (0, 0, 0, 0))
        ImageDraw.Draw(image).ellipse((10, 10, 90, 70), fill="yellow")
        image.save(self.seal)
        self.static = self.root / "static.png"
        static = Image.new("RGBA", (100, 80), (0, 0, 0, 0))
        ImageDraw.Draw(static).ellipse((10, 10, 90, 70), fill="blue")
        static.save(self.static)
        self.prompt = self.root / "prompt.txt"
        self.prompt.write_text("Prompt literal de teste: preservar a referência.", encoding="utf-8")

    def call(self, *args, code=0):
        return self.invoke(SCRIPT, args, code)

    def layers(self, *args, code=0):
        return self.invoke(LAYERS, args, code)

    def invoke(self, script, args, code):
        result = subprocess.run([sys.executable, "-X", "utf8", str(script), *map(str, args)],
                                capture_output=True, encoding="utf-8")
        self.assertEqual(result.returncode, code, result.stdout + result.stderr)
        return json.loads(result.stdout)

    def prepare(self):
        result = self.call("prepare", "--input", self.incoming, "--output", self.output, "--recursive")
        self.job = next(self.output.glob("imagem-*"))
        return result

    def record(self, asset, path, code=0, format_key=None, element=None):
        flags = (["--format", format_key] if format_key else []) + (["--element", element] if element else [])
        return self.call("record", "--job", self.job, "--asset", asset,
                         "--file", path, "--prompt-file", self.prompt, *flags, code=code)

    def review(self, asset, decision="approved", attempt=1, code=0, format_key=None, element=None):
        flags = (["--format", format_key] if format_key else []) + (["--element", element] if element else [])
        return self.call("review", "--job", self.job, "--asset", asset,
                         "--attempt", attempt, "--decision", decision, "--reviewer", "agent",
                         "--notes", "Fixture técnica de teste, sem avaliação de campanha real", *flags, code=code)

    def plan(self):
        plan = {"elements": [{"id": "estatico", "description": "Elipse azul fixa", "animated": False},
                             {"id": "ornamento", "description": "Elipse amarela animável", "animated": True}],
                "formats": {key: {"width": size[0], "height": size[1],
                                   "layers": [{"id": "estatico", "cx": 0.15, "cy": 0.75,
                                               "width": 0.2, "rotation": 0, "opacity": 1},
                                              {"id": "ornamento", "cx": 0.5, "cy": 0.5,
                                               "width": 0.25, "rotation": 0, "opacity": 1}],
                                   "seal": {"cx": 0.5, "cy": 0.18, "width": 0.22,
                                            "rotation": 0, "opacity": 1}}
                            for key, size in FORMATS.items()}}
        path = self.root / "plan.json"
        path.write_text(json.dumps(plan), encoding="utf-8")
        self.layers("plan", "--job", self.job, "--file", path)
        return path

    def test_layered_theme_completion_resume_dedup_and_tamper_detection(self):
        (self.incoming / "duplicada.png").write_bytes(self.original.read_bytes())
        first = self.prepare()
        self.assertEqual(first["jobs"], 1)
        self.assertEqual(first["scanned"], 2)
        crop = self.call("crop", "--job", self.job, "--box", 10, 20, 50, 40,
                         "--note", "Recorte de fixture")
        with Image.open(crop["crop"]) as image, Image.open(self.original) as original:
            self.assertEqual(image.size, (50, 40))
            self.assertEqual(image.tobytes(), original.crop((10, 20, 60, 60)).tobytes())
        self.assertEqual((self.job / "original.png").read_bytes(), self.original.read_bytes())
        self.record("selo", self.seal)
        self.assertFalse((self.job / "finais/selo.png").exists())
        self.record("selo", self.seal, code=1)  # Duplicate is not a second generation.
        self.review("selo", decision="retry")
        self.call("review", "--job", self.job, "--asset", "selo", "--attempt", 1,
                  "--decision", "approved", "--reviewer", "user",
                  "--notes", "Usuário aprovou a aparência desta tentativa")
        # An approved old-style pair does not satisfy the five target formats.
        self.record("fundo", self.background, format_key="master")
        result = self.review("fundo", format_key="master")
        self.assertEqual(result["status"], "pending")
        plan_file = self.plan()
        element_crop = self.call("crop", "--job", self.job, "--element", "ornamento",
                                 "--box", 0, 0, 40, 40, "--note", "Recorte do elemento de teste")
        self.assertIn("elemento-ornamento-recorte", element_crop["crop"])
        self.record("elemento", self.seal, element="ornamento")
        self.review("elemento", element="ornamento")
        self.record("elemento", self.static, element="estatico")
        self.review("elemento", element="estatico")
        for key, size in FORMATS.items():
            path = self.root / (key + ".png")
            Image.new("RGB", size, "orange").save(path)
            self.record("fundo", path, format_key=key)
            result = self.review("fundo", format_key=key)
            self.assertEqual(result["status"], "pending")  # Still needs composition review.
        self.call("summary", "--output", self.output, code=2)
        composition = self.layers("compose", "--job", self.job)
        for key, size in FORMATS.items():
            with Image.open(self.job / composition["previews"][key]["file"]) as preview:
                self.assertEqual(preview.size, size)
                self.assertEqual(preview.getpixel((size[0] // 2, size[1] // 2)), (255, 255, 0))
                self.assertEqual(preview.getpixel((0, 0)), (255, 165, 0))
        self.call("summary", "--output", self.output, code=2)
        result = self.layers("review", "--job", self.job, "--decision", "approved",
                             "--reviewer", "agent", "--notes", "Cinco prévias de fixture conferidas")
        self.assertEqual(result["status"], "pending")  # Cropped shared objects are not a delivery.
        delivery = self.layers("deliver", "--job", self.job)
        self.assertEqual(delivery["pngs"], 15)
        root = Path(delivery["root"])
        for key, size in FORMATS.items():
            with Image.open(root / key / "fundo.png") as bg, \
                 Image.open(root / key / "elementos.png") as elements, \
                 Image.open(root / key / "selo.png") as seal, \
                 Image.open(self.job / delivery["previews"][key]["file"]) as preview:
                self.assertEqual(bg.size, size)
                self.assertEqual(elements.size, size)
                self.assertEqual(seal.size, size)
                center = (size[0] // 2, size[1] // 2)
                fixed = (round(size[0] * 0.15), round(size[1] * 0.75))
                self.assertEqual(bg.getpixel(center), (255, 165, 0, 255))
                self.assertEqual(bg.getpixel(fixed), (0, 0, 255, 255))
                self.assertEqual(elements.getpixel(center), (255, 255, 0, 255))
                self.assertEqual(elements.getpixel(fixed)[3], 0)
                self.assertEqual(seal.getpixel(center)[3], 0)
                self.assertGreater(seal.getpixel((size[0] // 2, round(size[1] * 0.18)))[3], 0)
                overlaid = Image.alpha_composite(Image.alpha_composite(bg, elements), seal)
                self.assertEqual(overlaid.convert("RGB").tobytes(), preview.convert("RGB").tobytes())
        self.call("summary", "--output", self.output, code=2)
        result = self.layers("review-delivery", "--job", self.job, "--decision", "approved",
                             "--reviewer", "agent", "--notes", "15 camadas conferidas em origem zero; estático separado do animável")
        self.assertEqual(result["status"], "complete")
        self.assertEqual((self.job / "finais/selo.png").read_bytes(), self.seal.read_bytes())
        manifest_before = (self.job / "job.json").read_bytes()
        second = self.prepare()
        self.assertEqual(second["scanned"], 2)  # Output nested in input is excluded.
        self.assertEqual((self.job / "job.json").read_bytes(), manifest_before)
        report = self.call("summary", "--output", self.output)
        self.assertEqual(report["complete"], 1)
        self.record("selo", self.seal, code=1)  # Approved asset protected.
        self.review("selo", decision="retry", code=1)
        plan = json.loads(plan_file.read_text(encoding="utf-8"))
        plan["formats"]["story"]["layers"][0]["cx"] = 0.8
        plan_file.write_text(json.dumps(plan), encoding="utf-8")
        self.layers("plan", "--job", self.job, "--file", plan_file)
        changed = json.loads((self.job / "job.json").read_text(encoding="utf-8"))
        self.assertEqual(changed["status"], "pending")
        self.assertNotIn("composition", changed)
        self.assertTrue(changed["composition_history"])
        self.assertNotIn("delivery", changed)
        self.assertTrue(changed["delivery_history"])
        self.assertEqual(changed["assets"]["elemento-ornamento"]["status"], "approved")
        self.call("summary", "--output", self.output, code=2)
        (self.job / "finais/selo.png").write_bytes(b"corrupted")
        report = self.call("summary", "--output", self.output, code=2)
        self.assertEqual(report["pending"], 1)
        summary = json.loads((self.output / "resumo.json").read_text(encoding="utf-8"))
        self.assertEqual(summary["jobs"][0]["assets"]["selo"]["status"], "needs-review")

    def test_technical_gate_blocks_invalid_outputs(self):
        self.prepare()
        opaque = self.call("check", "--file", self.original, "--asset", "selo", code=2)
        self.assertFalse(opaque["ok"])
        empty = self.root / "empty.png"
        Image.new("RGBA", (80, 80), (0, 0, 0, 0)).save(empty)
        self.call("check", "--file", empty, "--asset", "selo", code=2)
        self.call("check", "--file", self.seal, "--asset", "fundo", "--format", "square", code=2)
        self.record("fundo", self.background, code=1)  # Cannot omit destination.
        square = self.root / "wrong-ratio.png"
        Image.new("RGB", (100, 100), "blue").save(square)
        result = self.record("fundo", square, format_key="post", code=2)
        self.assertFalse(result["technical"]["ok"])
        self.review("fundo", format_key="post", code=1)
        self.assertFalse((self.job / "finais/fundo.png").exists())
        report = self.call("summary", "--output", self.output, code=2)
        self.assertEqual(report["pending"], 1)
        self.call("crop", "--job", self.job, "--box", 0, 0, 121, 160,
                  "--note", "Inválido", code=1)
        disguised = self.root / "not-png.png"
        Image.new("RGB", (100, 100), "white").save(disguised, format="JPEG")
        self.call("check", "--file", disguised, "--asset", "fundo", "--format", "square", code=2)
        same_ratio_wrong_size = self.root / "small-post.png"
        Image.new("RGB", (108, 135), "blue").save(same_ratio_wrong_size)
        self.call("check", "--file", same_ratio_wrong_size, "--asset", "fundo", "--format", "post", code=2)
        self.record("elemento", self.seal, element="not-planned", code=1)

    def test_broken_sources_and_content_changes_do_not_stop_batch(self):
        broken = self.incoming / "quebrada.jpg"
        broken.write_bytes(b"invalid")
        animated = self.incoming / "animation.gif"
        Image.new("RGB", (10, 10), "red").save(animated, save_all=True,
                                               append_images=[Image.new("RGB", (10, 10), "blue")])
        result = self.prepare()
        self.assertEqual(result["jobs"], 1)
        self.assertEqual(result["errors"], 2)
        Image.new("RGB", (120, 160), "green").save(self.original)
        result = self.prepare()
        self.assertEqual(len(list(self.output.glob("imagem-*/job.json"))), 2)
        report = self.call("summary", "--output", self.output, code=2)
        self.assertEqual(report["pending"], 2)
        self.assertEqual(report["errors"], 2)

    def test_crop_honors_exif_and_never_mutates_source(self):
        portrait = self.incoming / "phone.jpg"
        exif = Image.Exif()
        exif[274] = 6  # Display 40 x 20 after rotation.
        Image.new("RGB", (20, 40), "purple").save(portrait, exif=exif)
        original_bytes = portrait.read_bytes()
        output = self.root / "phone-output"
        self.call("prepare", "--input", portrait, "--output", output)
        job = next(output.glob("imagem-*"))
        crop = self.call("crop", "--job", job, "--box", 20, 0, 20, 20,
                         "--note", "Coordenadas na orientação de exibição")
        with Image.open(crop["crop"]) as image:
            self.assertEqual(image.size, (20, 20))
        self.assertEqual(portrait.read_bytes(), original_bytes)

    def test_legacy_migration_preserves_files_and_invalidates_pair_completion(self):
        self.prepare()
        self.record("selo", self.seal)
        self.review("selo")
        self.record("fundo", self.background, format_key="master")
        self.review("fundo", format_key="master")
        manifest = self.job / "job.json"
        legacy = json.loads(manifest.read_text(encoding="utf-8"))
        legacy["version"] = 1
        legacy["status"] = "complete"
        legacy["assets"] = {key: legacy["assets"][key] for key in ("selo", "fundo")}
        legacy.pop("required_assets", None)
        manifest.write_text(json.dumps(legacy), encoding="utf-8")
        self.prepare()
        updated = json.loads(manifest.read_text(encoding="utf-8"))
        self.assertEqual(updated["version"], 2)
        self.assertEqual(updated["status"], "pending")
        self.assertEqual(updated["assets"]["selo"]["status"], "approved")
        for key in FORMATS:
            self.assertEqual(updated["assets"]["fundo-" + key]["status"], "pending")
        self.assertEqual((self.job / "finais/fundo.png").read_bytes(), self.background.read_bytes())
        self.call("summary", "--output", self.output, code=2)

    def test_export_exact_dimensions_and_missing_formats_rejected(self):
        self.prepare()
        output = self.root / "exported-post.png"
        source = self.root / "near-post.png"
        Image.new("RGB", (1122, 1402), "orange").save(source)
        raw = source.read_bytes()
        self.layers("export", "--file", source, "--output", output, "--format", "post")
        self.call("check", "--file", output, "--asset", "fundo", "--format", "post")
        self.assertEqual(source.read_bytes(), raw)
        self.assertTrue(output.with_suffix(".export.json").exists())
        self.layers("export", "--file", self.background, "--output", self.root / "bad-tv.png",
                    "--format", "tv", code=1)
        self.layers("export", "--file", source, "--output", output, "--format", "post", code=1)
        plan_file = self.plan()
        original = json.loads(plan_file.read_text(encoding="utf-8"))
        invalid = dict(original)
        invalid["formats"] = {"post": original["formats"]["post"]}
        invalid_file = self.root / "invalid-plan.json"
        invalid_file.write_text(json.dumps(invalid), encoding="utf-8")
        self.layers("plan", "--job", self.job, "--file", invalid_file, code=1)
        self.record("fundo", output, format_key="post")
        self.assertTrue((self.job / "tentativas/fundo-post-001.export.json").exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
