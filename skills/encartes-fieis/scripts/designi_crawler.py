#!/usr/bin/env python3
"""Collect public Designi reference previews locally before any generation."""

import argparse
import base64
import csv
import hashlib
import io
import json
import re
import sys
import time
import unicodedata
from pathlib import Path
from urllib.parse import urlencode, urljoin, urlsplit
from urllib.robotparser import RobotFileParser

import requests
from PIL import Image

from encartes import FORMATS, now, read_json, sha256, write_json


ORIGIN = "https://www.designi.com.br"
AGENT = "MercadoFlowReferenceCrawler/1.0"
TERMS = ["supermercado", "encartes de supermercado", "ofertas", "selo 3D"]
COLLECTION_TERMS = ["supermercado", "encarte supermercado", "ofertas supermercado"]
CDN_HOST = "img.cdndsgni.com"
MAX_IMAGE_BYTES = 25 * 1024 * 1024
MARKET_WORDS = ("supermerc", "encarte", "tabloide", "hortifr", "acougue", "padaria", "mercearia", "atacarejo")


class AccessDenied(ValueError):
    pass


def normalized(value):
    return "".join(c for c in unicodedata.normalize("NFKD", str(value)) if not unicodedata.combining(c)).lower()


def slug(value):
    return re.sub(r"[^a-z0-9]+", "-", normalized(value)).strip("-")[:90] or "referencia"


def safe_id(value):
    value = str(value)
    if not re.fullmatch(r"[a-zA-Z0-9_-]{1,80}", value):
        raise ValueError("Identificador de catálogo inválido")
    return value


def parse_client_config(bundle):
    base = re.search(r'SUPABASE_URL[^=,;]{0,12}="(https://[a-z0-9]+\.supabase\.co)"', bundle)
    key = re.search(r'SUPABASE_PUBLISHABLE_KEY="([A-Za-z0-9_.-]+)"', bundle)
    if not base or not key:
        raise ValueError("Configuração pública do site mudou; revisar o adaptador antes de continuar")
    value = key.group(1)
    if value.startswith("eyJ"):
        payload = value.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        if claims.get("role") != "anon":
            raise ValueError("O adaptador aceita apenas o cliente público anônimo do site")
    elif not value.startswith("sb_publishable_"):
        raise ValueError("Formato inesperado de cliente público")
    return base.group(1), value


def classify(hit):
    text = normalized(" ".join(str(hit.get(k, "")) for k in ("originalFilename", "keywords", "description", "keywords_pt")))
    title = normalized(hit.get("originalFilename", ""))
    if hit.get("status", "active") != "active":
        return "skip", "inactive"
    if normalized(hit.get("typeExc", "")) in {"aep", "motion", "mp4", "mov", "video"} or hit.get("video_time"):
        return "skip", "video-or-motion"
    if "selo" in title or "texto 3d" in title:
        if any(word in text for word in ("oferta", "supermerc", "econom", "promoc", "hortifr", "acougue", "padaria")):
            return "seal", None
    if any(word in text for word in MARKET_WORDS):
        return "composition", None
    return "skip", "outside-supermarket-scope"


def normalize_hit(hit):
    identifier = safe_id(hit["id"])
    short = hit.get("shortUrl") or identifier
    safe_id(short)
    image = hit.get("image_url") or f"https://{CDN_HOST}/preview/{identifier}-m.jpg"
    url = urlsplit(image)
    if url.scheme != "https" or url.hostname != CDN_HOST or not url.path.startswith("/preview/"):
        raise ValueError("Imagem fora do CDN público de prévias do Designi")
    # This transformation is the same getFullResImageUrl used by the site.
    path = re.sub(r"-m\.jpg$", ".jpg", url.path, flags=re.I)
    kind, skipped = classify(hit)
    return {"id": identifier, "title": str(hit.get("originalFilename") or identifier),
            "source_url": ORIGIN + "/" + short,
            "preview_url": f"https://{CDN_HOST}{path}",
            "thumbnail_url": image, "kind": kind, "skip_reason": skipped,
            "license_reported": str(hit.get("minUserLevel") or "not-reported"),
            "author": str(hit.get("fileUsername") or ""),
            "source_format": str(hit.get("typeExc") or ""),
            "source_dimensions_reported": {"width": hit.get("imgW"), "height": hit.get("imgH")},
            "discoveries": [], "status": "discovered"}


class Client:
    """Only anonymous public search/read actions and public preview downloads."""

    def __init__(self, root, delay=0.8, session=None):
        self.root = Path(root)
        self.session = session or requests.Session()
        self.session.headers.update({"User-Agent": AGENT, "Accept": "application/json,text/html,image/*;q=0.9"})
        self.delay = max(0.2, delay)
        self.last_request = 0
        self.base = self.public_key = None

    def request(self, method, url, **kwargs):
        for attempt in range(3):
            wait = self.delay - (time.monotonic() - self.last_request)
            if wait > 0:
                time.sleep(wait)
            self.last_request = time.monotonic()
            response = self.session.request(method, url, timeout=(10, 45), **kwargs)
            if response.status_code in (401, 403):
                response.close()
                raise AccessDenied("Acesso negado pelo serviço; coleta suspensa sem contornar autenticação ou bloqueio")
            if response.status_code in (429, 500, 502, 503, 504) and attempt < 2:
                retry_after = response.headers.get("Retry-After", "")
                pause = min(30, int(retry_after)) if retry_after.isdigit() else 2 ** (attempt + 1)
                response.close()
                time.sleep(pause)
                continue
            response.raise_for_status()
            return response
        raise ValueError("Serviço indisponível")

    def bootstrap(self):
        robots = self.request("GET", ORIGIN + "/robots.txt")
        parser = RobotFileParser()
        parser.parse(robots.text.splitlines())
        if not parser.can_fetch(AGENT, ORIGIN + "/busca") or not parser.can_fetch(AGENT, ORIGIN + "/colecoes"):
            raise ValueError("robots.txt não permite as buscas solicitadas para este crawler")
        home = self.request("GET", ORIGIN + "/")
        scripts = re.findall(r'<script[^>]+src="([^"]+)"', home.text)
        bundles = [urljoin(ORIGIN, path) for path in scripts if path.startswith("/assets/") and path.endswith(".js")]
        if not bundles:
            raise ValueError("Bundle público de busca não localizado")
        bundle_url = bundles[0]
        bundle = self.request("GET", bundle_url)
        self.base, self.public_key = parse_client_config(bundle.text)
        # Persist evidence and version, never the public client token or sessions.
        write_json(self.root / "inspecao/runtime.json", {
            "checked_at": now(), "origin": ORIGIN, "user_agent": AGENT,
            "bundle_url": bundle_url, "bundle_sha256": hashlib.sha256(bundle.content).hexdigest(),
            "api_origin": self.base, "actions": ["search", "searchCollections"],
            "robots_sha256": hashlib.sha256(robots.content).hexdigest(), "robots_allows_search": True})

    def api(self, body):
        if body.get("action") not in {"search", "searchCollections"}:
            raise ValueError("Apenas ações públicas de busca são permitidas")
        response = self.request("POST", self.base + "/functions/v1/meilisearch-proxy",
                                json=body, headers={"apikey": self.public_key,
                                                    "Authorization": "Bearer " + self.public_key,
                                                    "Origin": ORIGIN})
        data = response.json()
        if not isinstance(data, dict) or not isinstance(data.get("hits"), list):
            raise ValueError("Resposta de busca inesperada")
        return data

    def search(self, term, page, per_page, collection_id=None):
        return self.api({"action": "search", "query": term, "page": page, "hitsPerPage": per_page,
                         "indexName": "files", "filters": {"collection_id": collection_id} if collection_id else {},
                         "logSearch": False})

    def collections(self, term, page, per_page):
        return self.api({"action": "searchCollections", "query": term, "page": page,
                         "hitsPerPage": per_page, "format": "", "sortBy": "destaques"})

    def download(self, url):
        if urlsplit(url).hostname != CDN_HOST or not url.startswith("https://"):
            raise ValueError("Download restrito ao CDN público de prévias")
        response = self.request("GET", url, stream=True, allow_redirects=False)
        if response.is_redirect:
            response.close()
            raise ValueError("Redirecionamento de imagem não seguido automaticamente; conferir URL")
        try:
            content = bytearray()
            for chunk in response.iter_content(65536):
                content.extend(chunk)
                if len(content) > MAX_IMAGE_BYTES:
                    raise ValueError("Prévia excede 25 MB")
            return bytes(content)
        finally:
            response.close()


def inspect_image(content):
    with Image.open(io.BytesIO(content)) as image:
        if image.format not in {"JPEG", "PNG", "WEBP"} or getattr(image, "n_frames", 1) != 1:
            raise ValueError("Prévia deve ser JPEG, PNG ou WebP estático")
        if max(image.size) > 6000 or min(image.size) < 100:
            raise ValueError("Dimensões da prévia fora da faixa aceita")
        image.load()
        return {"width": image.width, "height": image.height,
                "extension": {"JPEG": ".jpg", "PNG": ".png", "WEBP": ".webp"}[image.format]}


def orientation(width, height):
    ratio = width / height
    if abs(ratio - 1) < 0.02:
        return "square"
    if abs(ratio - 9 / 16) < 0.02:
        return "story"
    return "landscape" if ratio > 1 else "portrait"


def paginated(fetch, max_pages):
    page = 1
    while max_pages == 0 or page <= max_pages:
        response = fetch(page)
        yield page, response
        total = int(response.get("totalPages") or 0)
        if not response["hits"] or page >= total:
            break
        page += 1


def add_hits(catalog, hits, discovery, errors):
    ids = []
    for hit in hits:
        try:
            record = normalize_hit(hit)
            identifier = record["id"]
            existing = catalog.setdefault(identifier, record)
            # Refresh public metadata without losing local checksums and status.
            for key in ("title", "source_url", "preview_url", "kind", "skip_reason", "license_reported"):
                existing[key] = record[key]
            if discovery not in existing["discoveries"]:
                existing["discoveries"].append(discovery)
            ids.append(identifier)
        except (ValueError, KeyError) as error:
            errors.append({"phase": "normalize", "message": str(error), "source": discovery})
    return ids


def select_diverse(catalog, groups, limit):
    """Round-robin search and collection origins; prefer complete compositions."""
    selected, seen = [], set()
    for kind in ("composition", "seal"):
        lists = [[identifier for identifier in ids if catalog[identifier]["kind"] == kind] for ids in groups]
        index = 0
        while any(index < len(ids) for ids in lists):
            for ids in lists:
                if index < len(ids) and ids[index] not in seen:
                    seen.add(ids[index])
                    selected.append(ids[index])
                    if limit and len(selected) >= limit:
                        return selected
            index += 1
    return selected


def verify_local(root, record):
    relative = record.get("local_file")
    if not relative or not record.get("sha256"):
        return False
    path = (root / relative).resolve()
    return path.is_relative_to(root.resolve()) and path.is_file() and sha256(path) == record["sha256"]


def collect(args, client=None):
    root = Path(args.output).resolve()
    root.mkdir(parents=True, exist_ok=True)
    catalog_path = root / "catalogo.json"
    catalog = read_json(catalog_path).get("items", {}) if catalog_path.exists() else {}
    client = client or Client(root, args.delay)
    errors, groups, discoveries, collections = [], [], [], {}
    state = {"version": 1, "started_at": now(), "status": "collecting", "ready_for_generation": False,
             "terms": args.terms or TERMS, "collection_terms": COLLECTION_TERMS,
             "limits": {"references": args.limit, "search_pages": args.pages,
                        "collection_pages": args.collection_pages, "max_collections": args.max_collections,
                        "hits_per_page": args.per_page},
             "target_formats": {k: {"width": w, "height": h} for k, (w, h) in FORMATS.items()}}
    write_json(root / "coleta.json", state)
    try:
        client.bootstrap()
        # Discovery always finishes before selected files are downloaded; generation
        # is a separate stage and cannot run as a side effect of an HTTP callback.
        for term in state["terms"]:
            group = []
            for page, response in paginated(lambda page: client.search(term, page, args.per_page), args.pages):
                source = {"type": "search", "term": term, "page": page,
                          "url": ORIGIN + "/busca?" + urlencode({"t": term, "page": page})}
                ids = add_hits(catalog, response["hits"], source, errors)
                group.extend(ids)
                evidence = {"source": source, "ids": ids, "total_hits": response.get("totalHits"),
                            "total_pages": response.get("totalPages"), "checked_at": now()}
                discoveries.append(evidence)
                write_json(root / f"buscas/{slug(term)}/pagina-{page:03}.json", evidence)
            groups.append(group)
            write_json(catalog_path, {"version": 1, "items": catalog})
        for term in COLLECTION_TERMS:
            for page, response in paginated(lambda page: client.collections(term, page, args.per_page), args.collection_pages):
                for hit in response["hits"]:
                    identifier = safe_id(hit["collection_id"])
                    entry = {"id": identifier, "name": hit.get("collection_name"),
                             "keyword": hit.get("keyword"), "source_url": ORIGIN + "/c/" + identifier,
                             "reported_files": hit.get("total_files"), "discovered_by": [term]}
                    if identifier in collections:
                        if term not in collections[identifier]["discovered_by"]:
                            collections[identifier]["discovered_by"].append(term)
                    else:
                        collections[identifier] = entry
        collection_ids = list(collections)
        if args.max_collections:
            collection_ids = collection_ids[:args.max_collections]
        for identifier in collection_ids:
            entry = collections[identifier]
            group = []
            for page, response in paginated(lambda page: client.search("", page, args.per_page, identifier), args.pages):
                source = {"type": "collection", "id": identifier, "name": entry["name"],
                          "page": page, "url": entry["source_url"]}
                group.extend(add_hits(catalog, response["hits"], source, errors))
            entry["file_ids"] = list(dict.fromkeys(group))
            entry["visited"] = True
            groups.append(group)
            write_json(root / f"colecoes/{identifier}/colecao.json", entry)
        write_json(root / "colecoes.json", {"items": list(collections.values()), "visited": collection_ids})
        selected = select_diverse(catalog, groups, args.limit)
        state.update(status="downloading", discovered=len(catalog), selected_ids=selected)
        write_json(root / "coleta.json", state)
        content_paths = {record["sha256"]: record["local_file"] for record in catalog.values()
                         if verify_local(root, record)}
        for identifier in selected:
            record = catalog[identifier]
            if verify_local(root, record):
                record["status"] = "downloaded"
                continue
            try:
                content = client.download(record["preview_url"])
                info = inspect_image(content)
                digest = hashlib.sha256(content).hexdigest()
                if digest in content_paths:
                    relative = content_paths[digest]
                    duplicate = True
                else:
                    relative = f"originais/{identifier}-{slug(record['title'])}{info['extension']}"
                    destination = root / relative
                    destination.parent.mkdir(parents=True, exist_ok=True)
                    if destination.exists():
                        if sha256(destination) != digest:
                            relative = f"originais/{identifier}-{digest[:12]}{info['extension']}"
                            destination = root / relative
                    if not destination.exists():
                        with destination.open("xb") as stream:
                            stream.write(content)
                    content_paths[digest] = relative
                    duplicate = False
                record.update(status="downloaded", local_file=relative, sha256=digest,
                              downloaded_at=now(), actual_dimensions={"width": info["width"], "height": info["height"]},
                              orientation=orientation(info["width"], info["height"]), duplicate_content=duplicate,
                              bytes=len(content), quality_flags=["low-resolution-preview"] if min(info["width"], info["height"]) < 480 else [])
                record.pop("download_error", None)
            except AccessDenied:
                raise
            except (requests.RequestException, ValueError, OSError, Image.DecompressionBombError) as error:
                record.update(status="download-error", download_error=str(error))
                errors.append({"phase": "download", "id": identifier, "message": str(error)})
            write_json(root / f"referencias/{identifier}/metadata.json", record)
            write_json(catalog_path, {"version": 1, "items": catalog})
        downloaded = sum(verify_local(root, catalog[identifier]) for identifier in selected)
        state.update(status="downloaded" if selected and downloaded == len(selected) and not errors else "needs-review",
                     ready_for_generation=bool(selected) and downloaded == len(selected) and not errors,
                     downloaded=downloaded, errors=errors, finished_at=now(), discoveries=discoveries,
                     unique_images=len({catalog[identifier].get("sha256") for identifier in selected if verify_local(root, catalog[identifier])}),
                     collections_discovered=len(collections), collections_visited=len(collection_ids),
                     selection_policy="round-robin across search/collection origins, compositions before isolated seals",
                     exhaustive=False)
        if args.limit and len(selected) < args.limit:
            state["ready_for_generation"] = False
            state["status"] = "needs-review"
            state["errors"].append({"phase": "selection", "message": "Menos referências elegíveis que o limite solicitado; ampliar páginas ou termos"})
    except (requests.RequestException, ValueError, OSError, KeyError) as error:
        state.update(status="blocked", ready_for_generation=False, finished_at=now())
        errors.append({"phase": "discovery", "message": str(error)})
        state["errors"] = errors
    write_json(catalog_path, {"version": 1, "items": catalog})
    write_json(root / "coleta.json", state)
    write_reports(root, catalog, state)
    return state


def write_reports(root, catalog, state):
    selected = [catalog[identifier] for identifier in state.get("selected_ids", [])]
    with (root / "catalogo.csv").open("w", encoding="utf-8-sig", newline="") as stream:
        fields = ["id", "title", "kind", "status", "source_url", "license_reported", "local_file", "sha256", "orientation"]
        writer = csv.DictWriter(stream, fieldnames=fields, extrasaction="ignore")
        writer.writeheader()
        for record in selected:
            writer.writerow({key: ("'" + str(value) if str(value).startswith(("=", "+", "-", "@")) else value)
                             for key, value in record.items() if key in fields})
    unique_items, by_hash = [], {}
    for item in selected:
        digest = item.get("sha256")
        if digest and digest in by_hash:
            by_hash[digest]["alias_ids"].append(item["id"])
            continue
        entry = {"id": item["id"], "title": item["title"], "reference": item.get("local_file"),
                 "sha256": digest, "kind": item["kind"], "quality_flags": item.get("quality_flags", []),
                 "source_url": item["source_url"], "generation_status": "pending", "alias_ids": [],
                 "instruction": "Inspecionar a imagem inteira para localizar o selo 3D. Gerar fundos estáticos elaborados nos cinco formatos, selo obrigatoriamente 3D recortado e cada objeto animável em PNG transparente individual. Posicionar automaticamente via MCP quando autorizado; nunca usar texto plano como selo nem reunir todos os objetos numa camada animável."}
        unique_items.append(entry)
        if digest:
            by_hash[digest] = entry
    queue = {"version": 1, "ready": state.get("ready_for_generation", False),
             "phase": "references-downloaded" if state.get("ready_for_generation") else "collection-incomplete",
             "source_manifest": "coleta.json", "required_formats": state["target_formats"],
             "items": unique_items}
    previous_queue = root / "fila-geracao.json"
    if previous_queue.exists():
        old = read_json(previous_queue)
        history = {(item["id"], item.get("sha256")): item for item in old.get("items", [])}
        for item in queue["items"]:
            previous = history.get((item["id"], item.get("sha256")))
            if previous:
                for key in ("generation_status", "job", "notes"):
                    if key in previous:
                        item[key] = previous[key]
    write_json(previous_queue, queue)
    lines = ["# Referências Designi", "", f"Estado: {state['status']}",
             f"Downloads conferidos: {state.get('downloaded', 0)} / {len(selected)}",
             f"Catálogo descoberto: {len(catalog)} | Coleções visitadas: {state.get('collections_visited', 0)}",
             "", "A coleta contém prévias públicas, com marcas e informações preservadas. Não contém os arquivos PSD/ZIP premium.",
             "A seleção é limitada e rastreável; não representa todo o catálogo do site.", "",
             "| ID | Referência | Dimensões baixadas | Tipo |", "|---|---|---|---|"]
    for item in selected:
        size = item.get("actual_dimensions", {})
        label = item["title"].replace("|", " ").replace("\n", " ")
        lines.append(f"| {item['id']} | [{label}]({item['source_url']}) | {size.get('width', '?')} × {size.get('height', '?')} | {item['kind']} |")
    if state.get("errors"):
        lines.extend(["", "## Pendências", ""])
        lines.extend("- " + error["message"] for error in state["errors"])
    (root / "relatorio.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def prepare_generation(root, output):
    """Prepare only this completed selection, not every old image in the directory."""
    from encartes import prepare
    from types import SimpleNamespace
    root = Path(root).resolve()
    state = read_json(root / "coleta.json")
    queue = read_json(root / "fila-geracao.json")
    catalog = read_json(root / "catalogo.json")["items"]
    if not state.get("ready_for_generation") or not queue.get("ready"):
        raise ValueError("Downloads não concluídos; preparar/gerar está bloqueado nesta fase")
    for identifier in state["selected_ids"]:
        if not verify_local(root, catalog[identifier]):
            raise ValueError("Uma referência foi alterada ou removida; conferir a coleta antes de preparar")
    expected_hashes = {catalog[identifier]["sha256"] for identifier in state["selected_ids"]}
    if len(queue["items"]) != len(expected_hashes) or {item.get("sha256") for item in queue["items"]} != expected_hashes:
        raise ValueError("Fila não corresponde integralmente à seleção deduplicada desta coleta")
    output = Path(output).resolve()
    for item in queue["items"]:
        if item["id"] not in state["selected_ids"] or item.get("sha256") != catalog[item["id"]]["sha256"]:
            raise ValueError("Item da fila fora da seleção atual")
        reference = (root / item["reference"]).resolve()
        if not reference.is_relative_to(root) or sha256(reference) != item["sha256"]:
            raise ValueError("Fila diverge dos arquivos baixados")
        report, _ = prepare(SimpleNamespace(input=str(reference), output=str(output), recursive=False))
        if report["errors"]:
            raise ValueError("Falha ao preparar job da referência " + item["id"])
        job = output / ("imagem-" + item["sha256"][:16])
        item["job"] = str(job)
        metadata = catalog[item["id"]]
        write_json(job / f"referencias/designi-{item['id']}.json", metadata)
    queue["jobs_prepared_at"] = now()
    write_json(root / "fila-geracao.json", queue)
    return len(queue["items"])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--output", default="data/encartes/designi")
    cli.add_argument("--limit", type=int, default=20, help="Referências selecionadas; 0 sem limite de seleção")
    cli.add_argument("--pages", type=int, default=1, help="Páginas por busca e coleção; 0 até o fim")
    cli.add_argument("--collection-pages", type=int, default=1)
    cli.add_argument("--max-collections", type=int, default=8, help="Coleções visitadas; 0 todas as descobertas")
    cli.add_argument("--per-page", type=int, default=12)
    cli.add_argument("--delay", type=float, default=0.8)
    cli.add_argument("--terms", nargs="+")
    cli.add_argument("--prepare-jobs", help="Preparar jobs somente depois de conferir todos os downloads selecionados")
    args = cli.parse_args()
    if min(args.limit, args.pages, args.collection_pages, args.max_collections) < 0 or not 1 <= args.per_page <= 60:
        cli.error("Limites devem ser não negativos e --per-page deve estar entre 1 e 60")
    state = collect(args)
    if args.prepare_jobs and state["ready_for_generation"]:
        try:
            prepare_generation(args.output, args.prepare_jobs)
        except (ValueError, OSError) as error:
            print(json.dumps({"status": "prepare-error", "ready_for_generation": False,
                              "error": str(error)}, ensure_ascii=False))
            return 2
    print(json.dumps({"status": state["status"], "ready_for_generation": state["ready_for_generation"],
                      "downloaded": state.get("downloaded", 0), "selected": len(state.get("selected_ids", [])),
                      "collections_visited": state.get("collections_visited", 0), "output": str(Path(args.output).resolve()),
                      "errors": state.get("errors", [])}, ensure_ascii=False, indent=2))
    return 0 if state["ready_for_generation"] else 2


if __name__ == "__main__":
    sys.exit(main())
