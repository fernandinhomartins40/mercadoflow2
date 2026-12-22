"""Offline crawler contract tests: no Designi traffic or generation calls."""

import base64
import io
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from PIL import Image

from designi_crawler import (AccessDenied, Client, collect, inspect_image, normalize_hit, parse_client_config,
                             paginated, prepare_generation, select_diverse)


def hit(identifier, title="Encarte Supermercado Ofertas"):
    return {"id": str(identifier), "shortUrl": "arquivo" + str(identifier),
            "originalFilename": title, "image_url": f"https://img.cdndsgni.com/preview/{identifier}-m.jpg",
            "status": "active", "minUserLevel": "premium", "typeExc": "PSD", "imgW": "800", "imgH": "1000"}


class FakeClient:
    def __init__(self):
        self.downloads = []
        self.failed = False
        output = io.BytesIO()
        Image.new("RGB", (800, 1000), "red").save(output, format="JPEG")
        self.content = output.getvalue()

    def bootstrap(self):
        pass

    def search(self, term, page, per_page, collection_id=None):
        records = [hit(3), hit(1)] if collection_id else [hit(1), hit(2)]
        return {"hits": records, "totalPages": 1, "totalHits": len(records)}

    def collections(self, term, page, per_page):
        return {"hits": [{"collection_id": "collection1", "collection_name": "Supermercado",
                          "keyword": "supermercado", "total_files": 2}], "totalPages": 1}

    def download(self, url):
        self.downloads.append(url)
        if self.failed:
            raise OSError("network fixture failure")
        return self.content


class CrawlerTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory(prefix="designi-crawler-test-")
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name)
        self.args = SimpleNamespace(output=str(self.root / "referencias"), delay=0.2,
                                    limit=3, pages=1, collection_pages=1,
                                    max_collections=8, per_page=12, terms=["supermercado", "ofertas"])

    def test_collection_provenance_content_dedup_and_resume(self):
        client = FakeClient()
        state = collect(self.args, client)
        self.assertTrue(state["ready_for_generation"])
        self.assertEqual(state["downloaded"], 3)
        self.assertEqual(state["unique_images"], 1)
        root = Path(self.args.output)
        self.assertEqual(len(list((root / "originais").glob("*.jpg"))), 1)
        catalog = json.loads((root / "catalogo.json").read_text(encoding="utf-8"))["items"]
        self.assertTrue(any(source["type"] == "collection" for source in catalog["3"]["discoveries"]))
        queue = json.loads((root / "fila-geracao.json").read_text(encoding="utf-8"))
        self.assertEqual(len(queue["items"]), 1)
        self.assertEqual(len(queue["items"][0]["alias_ids"]), 2)
        self.assertEqual(set(queue["required_formats"]), {"story", "post", "square", "a4", "tv"})
        first_downloads = len(client.downloads)
        collect(self.args, client)
        self.assertEqual(len(client.downloads), first_downloads)
        jobs = self.root / "jobs"
        self.assertEqual(prepare_generation(root, jobs), 1)
        self.assertEqual(len(list(jobs.glob("imagem-*/job.json"))), 1)
        self.assertEqual(next(jobs.glob("imagem-*/original.jpg")).read_bytes(), client.content)
        queue_path = root / "fila-geracao.json"
        queue = json.loads(queue_path.read_text(encoding="utf-8"))
        queue["items"] = []
        queue_path.write_text(json.dumps(queue), encoding="utf-8")
        with self.assertRaises(ValueError):
            prepare_generation(root, jobs)

    def test_failures_and_tampering_prevent_generation(self):
        client = FakeClient()
        client.failed = True
        state = collect(self.args, client)
        self.assertFalse(state["ready_for_generation"])
        with self.assertRaises(ValueError):
            prepare_generation(self.args.output, self.root / "jobs")
        client.failed = False
        collect(self.args, client)
        path = next((Path(self.args.output) / "originais").glob("*.jpg"))
        path.write_bytes(b"tampered")
        with self.assertRaises(ValueError):
            prepare_generation(self.args.output, self.root / "jobs")

    def test_only_public_preview_urls_and_valid_images(self):
        item = normalize_hit(hit(1))
        self.assertEqual(item["preview_url"], "https://img.cdndsgni.com/preview/1.jpg")
        malicious = hit(1)
        malicious["image_url"] = "http://127.0.0.1/private"
        with self.assertRaises(ValueError):
            normalize_hit(malicious)
        with self.assertRaises(OSError):
            inspect_image(b"not an image")
        catalog = {str(i): {"kind": "composition"} for i in range(4)}
        self.assertEqual(select_diverse(catalog, [["0", "1"], ["2", "3"]], 3), ["0", "2", "1"])

    def test_public_client_role_and_access_denied_stop(self):
        def token(role):
            return "eyJheader." + base64.urlsafe_b64encode(json.dumps({"role": role}).encode()).decode().rstrip("=") + ".signature"
        source = 'SUPABASE_URL$5="https://public.supabase.co",SUPABASE_PUBLISHABLE_KEY="' + token("anon") + '"'
        self.assertEqual(parse_client_config(source)[0], "https://public.supabase.co")
        with self.assertRaises(ValueError):
            parse_client_config(source.replace(token("anon"), token("service_role")))
        class DeniedClient(FakeClient):
            def download(self, url):
                self.downloads.append(url)
                raise AccessDenied("denied")
        denied = DeniedClient()
        state = collect(self.args, denied)
        self.assertEqual(state["status"], "blocked")
        self.assertEqual(len(denied.downloads), 1)

    def test_pagination_limits_and_full_traversal(self):
        calls = []
        def fetch(page):
            calls.append(page)
            return {"hits": [hit(page)], "totalPages": 3}
        self.assertEqual([page for page, _ in paginated(fetch, 1)], [1])
        calls.clear()
        self.assertEqual([page for page, _ in paginated(fetch, 0)], [1, 2, 3])
        self.assertEqual(calls, [1, 2, 3])


if __name__ == "__main__":
    unittest.main(verbosity=2)
