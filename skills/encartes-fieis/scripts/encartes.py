#!/usr/bin/env python3
"""Prepare, crop and track flyer assets. Generation and visual review belong to the agent."""

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageOps


EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp", ".gif"}
ASSETS = ("fundo", "selo", "elemento")
FORMATS = {
    "story": (1080, 1920),
    "post": (1080, 1350),
    "square": (1080, 1080),
    "a4": (2480, 3508),
    "tv": (1920, 1080),
}
REQUIRED_ASSETS = ("selo", *(f"fundo-{key}" for key in FORMATS))
MAX_BYTES = 25 * 1024 * 1024
MAX_SIDE = 6000


def now():
    return datetime.now(timezone.utc).isoformat()


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def write_text(path, content):
    """Atomic per-file writes; job ownership must be exclusive across agents."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix=".encartes-", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            stream.write(content)
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def write_json(path, content):
    write_text(path, json.dumps(content, ensure_ascii=False, indent=2) + "\n")


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def copy_new(source, target):
    target = Path(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    # Exclusive create: never silently replace a source, attempt or different final.
    with Path(source).open("rb") as incoming, target.open("xb") as outgoing:
        shutil.copyfileobj(incoming, outgoing)


def image_info(path):
    with Image.open(path) as image:
        if getattr(image, "n_frames", 1) != 1:
            raise ValueError("Imagem com múltiplos quadros: selecionar explicitamente um quadro antes de preparar")
        image.load()
        oriented = ImageOps.exif_transpose(image)
        return {"width": oriented.width, "height": oriented.height, "format": image.format}


def job_file(job, relative):
    candidate = (job / relative).resolve()
    if not candidate.is_relative_to(job) or candidate == job:
        raise ValueError("Caminho do manifest fora da pasta do job")
    return candidate


def required_keys(state):
    ids = state.get("layer_plan", {}).get("element_ids", [])
    return (*REQUIRED_ASSETS, *("elemento-" + element for element in ids))


def complete_state(state):
    return bool(state.get("layer_plan")) and all(state["assets"][key]["status"] == "approved"
                                                for key in required_keys(state)) and state.get("delivery", {}).get("status") == "approved"


def key_kind(key):
    if key.startswith("elemento-"):
        return "elemento", None
    if key == "selo":
        return "selo", None
    return "fundo", "master" if key == "fundo" else key.removeprefix("fundo-")


def composition_errors(job, state):
    errors = []
    plan = state.get("layer_plan")
    composition = state.get("composition")
    if not plan:
        return ["Plano de camadas ainda não definido"]
    if not composition:
        return ["Composição e prévias dos cinco formatos ainda não geradas"]
    if composition.get("status") != "approved":
        errors.append("Composição montada ainda não aprovada visualmente")
    try:
        if sha256(job_file(job, plan["file"])) != plan["sha256"]:
            errors.append("Plano de camadas foi alterado fora do histórico")
        if sha256(job_file(job, composition["file"])) != composition["sha256"]:
            errors.append("Manifest de composição foi alterado")
        if set(composition["asset_hashes"]) != set(required_keys(state)):
            errors.append("Composição não contém todos os assets obrigatórios")
        for key, expected in composition["asset_hashes"].items():
            final = state["assets"][key].get("final")
            if not final or sha256(job_file(job, final)) != expected:
                errors.append(f"Composição desatualizada: {key}")
        if set(composition["previews"]) != set(FORMATS):
            errors.append("Faltam prévias de formatos obrigatórios")
        for preview in composition["previews"].values():
            if sha256(job_file(job, preview["file"])) != preview["sha256"]:
                errors.append("Prévia ausente ou alterada: " + preview["file"])
    except (OSError, ValueError, KeyError) as error:
        errors.append(str(error))
    return errors


def delivery_errors(job, state):
    """Validate the user-facing contract: three full-canvas PNGs per format."""
    delivery = state.get("delivery")
    plan = state.get("layer_plan")
    if not plan or not delivery:
        return ["Entrega de três camadas alinhadas por formato ainda não exportada"]
    errors = []
    if delivery.get("contract") != "three-full-canvas-layers-v1":
        errors.append("Contrato de entrega antigo; exportar fundo, elementos e selo alinhados")
    if delivery.get("status") != "approved":
        errors.append("Entrega alinhada ainda não aprovada visualmente")
    try:
        if sha256(job_file(job, plan["file"])) != delivery["plan_sha256"]:
            errors.append("Plano mudou depois da exportação")
        if set(delivery["asset_hashes"]) != set(required_keys(state)):
            errors.append("Entrega não cobre todos os assets da análise")
        for key, digest in delivery["asset_hashes"].items():
            if sha256(job_file(job, state["assets"][key]["final"])) != digest:
                errors.append("Entrega desatualizada: " + key)
        expected = {f"{format_key}/{role}" for format_key in FORMATS for role in ("fundo", "elementos", "selo")}
        if set(delivery["files"]) != expected:
            errors.append("Entrega precisa conter 15 PNGs: três por formato")
        for key, entry in delivery["files"].items():
            format_key, role = key.split("/")
            path = job_file(job, entry["file"])
            if sha256(path) != entry["sha256"]:
                errors.append("Camada exportada foi alterada: " + key)
            with Image.open(path) as image:
                if image.format != "PNG" or image.size != FORMATS[format_key] or path.stat().st_size > MAX_BYTES:
                    errors.append("PNG fora do formato/dimensões/limite: " + key)
                alpha = image.convert("RGBA").getchannel("A").getextrema()
                if role == "fundo" and alpha != (255, 255):
                    errors.append("Fundo deve ser opaco: " + key)
                if role != "fundo" and ("A" not in image.getbands() or alpha[0] != 0):
                    errors.append("Camada deve ter transparência real: " + key)
                if role == "selo" and alpha[1] == 0:
                    errors.append("Selo vazio: " + key)
        if set(delivery["previews"]) != set(FORMATS):
            errors.append("Faltam prévias da entrega nos cinco formatos")
        for entry in delivery["previews"].values():
            if sha256(job_file(job, entry["file"])) != entry["sha256"]:
                errors.append("Prévia da entrega alterada: " + entry["file"])
    except (OSError, ValueError, KeyError) as error:
        errors.append(str(error))
    return errors


def load_job(path):
    job = Path(path).resolve()
    state = read_json(job / "job.json")
    if state.get("version") not in (1, 2):
        raise ValueError("Versão de job não suportada")
    source = job_file(job, state["source"]["copy"])
    if sha256(source) != state["source"]["sha256"]:
        raise ValueError("A cópia do original foi alterada; restaurar a fonte antes de continuar")
    # Keep the old generic background as an optional master; it cannot satisfy
    # any required application format merely because it was approved before.
    if state["version"] == 1:
        state["migrated_from_version"] = 1
    state["version"] = 2
    state["required_assets"] = list(required_keys(state))
    for key in required_keys(state):
        state["assets"].setdefault(key, {"status": "pending", "attempts": []})
    state["status"] = "complete" if complete_state(state) else "pending"
    return job, state


def save_job(job, state):
    state["updated_at"] = now()
    state["required_assets"] = list(required_keys(state))
    state["status"] = "complete" if complete_state(state) else "pending"
    write_json(job / "job.json", state)


def prepare(args):
    source = Path(args.input).resolve(strict=True)
    output = Path(args.output).resolve()
    if source == output:
        raise ValueError("Entrada e saída devem ser diferentes")
    output.mkdir(parents=True, exist_ok=True)
    index_path = output / "lote.json"
    index = read_json(index_path) if index_path.exists() else {"version": 1, "created_at": now(), "sources": []}
    entries = {entry["path"]: entry for entry in index["sources"]}
    if source.is_file():
        if source.suffix.lower() not in EXTENSIONS:
            raise ValueError("Extensão de imagem não suportada")
        paths = [source]
    else:
        candidates = source.rglob("*") if args.recursive else source.glob("*")
        paths = sorted((p for p in candidates if p.is_file() and p.suffix.lower() in EXTENSIONS
                        and not p.resolve().is_relative_to(output)), key=lambda p: str(p).casefold())
    for path in paths:
        full = str(path.resolve())
        try:
            info = image_info(path)
            digest = sha256(path)
            job_id = "imagem-" + digest[:16]
            job = output / job_id
            if (job / "job.json").exists():
                previous_version = read_json(job / "job.json").get("version")
                _, state = load_job(job)
                if state["source"]["sha256"] != digest:
                    raise ValueError("Colisão de identificador: usar outra pasta de saída")
                new_source = full not in state["source"]["paths"]
                if new_source:
                    state["source"]["paths"].append(full)
                if new_source or previous_version != state["version"]:
                    save_job(job, state)
            else:
                job.mkdir(parents=True, exist_ok=True)
                copied = "original" + path.suffix.lower()
                destination = job / copied
                if destination.exists():
                    if sha256(destination) != digest:
                        raise ValueError("Cópia de origem existente diverge da entrada")
                else:
                    copy_new(path, destination)
                if sha256(destination) != digest:
                    raise ValueError("A origem mudou durante a cópia; preparar novamente com uma fonte estável")
                state = {"version": 2, "id": job_id, "label": path.stem,
                         "created_at": now(), "status": "pending",
                         "source": {"copy": copied, "paths": [full], "sha256": digest, **info},
                         "crops": [], "required_assets": list(REQUIRED_ASSETS),
                         "assets": {a: {"status": "pending", "attempts": []} for a in REQUIRED_ASSETS}}
                save_job(job, state)
            entries[full] = {"path": full, "job": job_id, "sha256": digest, "error": None}
        except (OSError, ValueError, Image.DecompressionBombError) as error:
            entries[full] = {"path": full, "job": None, "error": str(error)}
    index["sources"] = sorted(entries.values(), key=lambda e: e["path"].casefold())
    index["updated_at"] = now()
    write_json(index_path, index)
    return {"index": str(index_path), "scanned": len(paths),
            "jobs": len({e["job"] for e in entries.values() if e["job"]}),
            "errors": sum(bool(e["error"]) for e in entries.values())}, 0


def crop(args):
    job, state = load_job(args.job)
    crop_key = "selo"
    if args.element:
        crop_key = "elemento-" + args.element
        if crop_key not in required_keys(state):
            raise ValueError("Definir o elemento no plano antes de recortar a referência")
    x, y, width, height = args.box
    if min(x, y) < 0 or min(width, height) < 1:
        raise ValueError("Caixa deve ter x/y não negativos e largura/altura positivas")
    source = job_file(job, state["source"]["copy"])
    sequence = max((c["id"] for c in state["crops"] if c.get("asset", "selo") == crop_key), default=0) + 1
    while (job / f"referencias/{crop_key}-recorte-{sequence:03}.png").exists():
        sequence += 1
    relative = f"referencias/{crop_key}-recorte-{sequence:03}.png"
    target = job / relative
    with Image.open(source) as image:
        image = ImageOps.exif_transpose(image)
        if x + width > image.width or y + height > image.height:
            raise ValueError(f"Recorte fora da imagem orientada ({image.width} x {image.height})")
        cropped = image.crop((x, y, x + width, y + height))
        if cropped.mode not in ("RGB", "RGBA", "L", "LA", "P"):
            cropped = cropped.convert("RGB")
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as stream:
            cropped.save(stream, format="PNG")
    metadata = {"id": sequence, "asset": crop_key, "file": relative, "box_xywh": args.box,
                "source_sha256": state["source"]["sha256"], "orientation": "exif-transposed",
                "note": args.note, "created_at": now()}
    write_json(target.with_suffix(".json"), metadata)
    state["crops"].append(metadata)
    save_job(job, state)
    return {"crop": str(target), "width": width, "height": height}, 0


def asset_key(args):
    if args.asset == "elemento":
        if args.format is not None:
            raise ValueError("Elementos são reutilizados pelos formatos; não usar --format")
        if not args.element or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", args.element):
            raise ValueError("Informar --element com ID estável em letras minúsculas, números e hífens")
        return "elemento-" + args.element
    if args.element is not None:
        raise ValueError("Usar --element apenas com --asset elemento")
    if args.asset == "selo":
        if args.format is not None:
            raise ValueError("O selo é compartilhado pelos formatos; não usar --format")
        return "selo"
    if args.format is None:
        raise ValueError("Informar --format story|post|square|a4|tv para o fundo; master é opcional")
    return "fundo" if args.format == "master" else "fundo-" + args.format


def technical(path, asset, reference=None, format_key=None):
    path = Path(path)
    report = {"file": str(path.resolve()), "asset": asset, "format": format_key, "checked_at": now(),
              "ok": False, "errors": [], "visual_review_required": True}
    errors = report["errors"]
    try:
        report["bytes"] = path.stat().st_size
        report["sha256"] = sha256(path)
        if report["bytes"] > MAX_BYTES:
            errors.append("Arquivo maior que 25 MB")
        with Image.open(path) as image:
            if image.format != "PNG":
                errors.append("O arquivo deve ser PNG real")
            if getattr(image, "n_frames", 1) != 1:
                errors.append("O resultado deve ser uma imagem estática")
            width, height = image.size
            report.update(width=width, height=height, mode=image.mode)
            if max(width, height) > MAX_SIDE:
                errors.append("Lado maior que 6000 px")
                return report
            image.load()
            alpha = image.convert("RGBA").getchannel("A")
            histogram = alpha.histogram()
            pixels = width * height
            report["alpha"] = {"min": alpha.getextrema()[0], "max": alpha.getextrema()[1],
                               "transparent_fraction": histogram[0] / pixels,
                               "nearly_opaque_fraction": sum(histogram[250:]) / pixels}
            if asset in ("selo", "elemento"):
                if "A" not in image.getbands() and "transparency" not in image.info:
                    errors.append("Asset isolado sem canal alfa/transparência")
                if histogram[0] / pixels < 0.01:
                    errors.append("Asset isolado sem área suficiente de transparência real (mínimo 1%)")
                if asset == "elemento" and alpha.getextrema()[1] == 0:
                    errors.append("Elemento vazio")
                if asset == "selo" and sum(histogram[250:]) / pixels < 0.05:
                    errors.append("Selo vazio ou sem área quase opaca suficiente (mínimo 5%)")
                border_hist = [0] * 256
                for edge in ((0, 0, width, 1), (0, height - 1, width, height),
                             (0, 0, 1, height), (width - 1, 0, width, height)):
                    border_hist = [a + b for a, b in zip(border_hist, alpha.crop(edge).histogram())]
                border_fraction = sum(border_hist[6:]) / sum(border_hist)
                report["alpha"]["occupied_border_fraction"] = border_fraction
                if asset == "selo" and border_fraction > 0.02:
                    errors.append("Contorno encosta na borda externa; conferir corte e margem transparente")
            else:
                if alpha.getextrema() != (255, 255):
                    errors.append("O fundo precisa ser totalmente opaco")
                if format_key in FORMATS:
                    expected = FORMATS[format_key]
                    report["expected_size"] = list(expected)
                    if (width, height) != expected:
                        errors.append(f"Dimensões incorretas para {format_key}: esperado {expected[0]} x {expected[1]} px; recebido {width} x {height}")
                elif format_key != "master":
                    errors.append("Formato de fundo obrigatório: story, post, square, a4 ou tv")
                elif reference is not None:
                    info = image_info(reference)
                    delta = abs((width / height) / (info["width"] / info["height"]) - 1)
                    report["aspect_ratio_relative_error"] = delta
                    if delta > 0.005:
                        errors.append("Proporção do fundo diverge mais de 0,5% da referência")
        report["ok"] = not errors
    except (OSError, ValueError, Image.DecompressionBombError) as error:
        errors.append(str(error))
    return report


def check(args):
    asset_key(args)
    report = technical(args.file, args.asset, args.reference, args.format)
    return report, 0 if report["ok"] else 2


def record(args):
    key = asset_key(args)
    job, state = load_job(args.job)
    if args.asset == "elemento" and key not in required_keys(state):
        raise ValueError("Definir o elemento no plano de camadas antes de registrar a geração")
    asset = state["assets"].setdefault(key, {"status": "pending", "attempts": []})
    if asset["status"] == "approved":
        raise ValueError("Asset já aprovado: preservar o final e usar outra pasta de revisão se solicitado")
    prompt = Path(args.prompt_file).read_text(encoding="utf-8").strip()
    if not prompt:
        raise ValueError("O prompt literal não pode estar vazio")
    source = Path(args.file).resolve(strict=True)
    # Keep corrupt output as an attempt, but do not pretend another format is PNG.
    if source.suffix.lower() != ".png":
        raise ValueError("Registrar um arquivo .png; não renomear JPEG para simular PNG")
    digest = sha256(source)
    for attempt in asset["attempts"]:
        if attempt["sha256"] == digest:
            raise ValueError(f"Resultado já registrado na tentativa {attempt['id']}; não duplicar a chamada")
    sequence = max((a["id"] for a in asset["attempts"]), default=0) + 1
    while (job / f"tentativas/{key}-{sequence:03}.png").exists():
        sequence += 1
    stem = f"tentativas/{key}-{sequence:03}"
    target = job / (stem + ".png")
    copy_new(source, target)
    write_text(job / (stem + ".prompt.txt"), prompt + "\n")
    export_metadata = source.with_suffix(".export.json")
    if export_metadata.exists():
        copy_new(export_metadata, job / (stem + ".export.json"))
    report = technical(target, args.asset, job_file(job, state["source"]["copy"]), args.format)
    write_json(job / (stem + ".tecnico.json"), report)
    attempt = {"id": sequence, "file": stem + ".png", "prompt": stem + ".prompt.txt",
               "technical_report": stem + ".tecnico.json", "sha256": digest,
               "created_at": now(), "status": "generated", "technical_ok": report["ok"], "reviews": []}
    asset["attempts"].append(attempt)
    asset["status"] = "generated" if report["ok"] else "needs-review"
    save_job(job, state)
    return {"attempt": sequence, "file": str(target), "technical": report,
            "next": "Comparar visualmente e registrar review; aprovação ainda pendente"}, 0 if report["ok"] else 2


def review(args):
    key = asset_key(args)
    if not args.notes.strip():
        raise ValueError("Registrar observações concretas da conferência visual")
    job, state = load_job(args.job)
    if key not in state["assets"]:
        raise ValueError("Asset sem tentativa registrada")
    asset = state["assets"][key]
    attempt = next((a for a in asset["attempts"] if a["id"] == args.attempt), None)
    if attempt is None:
        raise ValueError("Tentativa não encontrada")
    source = job_file(job, attempt["file"])
    if sha256(source) != attempt["sha256"]:
        raise ValueError("A tentativa foi alterada depois do registro")
    report = technical(source, args.asset, job_file(job, state["source"]["copy"]), args.format)
    if args.decision == "approved" and not report["ok"]:
        raise ValueError("A técnica impede aprovação: " + "; ".join(report["errors"]))
    if asset["status"] == "approved":
        if asset.get("approved_attempt") != args.attempt or args.decision != "approved":
            raise ValueError("Asset finalizado: manter o histórico e usar outra pasta para nova revisão")
    if args.decision == "approved":
        final_relative = (f"finais/elementos/{args.element}.png" if args.asset == "elemento"
                          else f"finais/{key}.png")
        final = job / final_relative
        if final.exists():
            if sha256(final) != attempt["sha256"]:
                raise ValueError("Final existente é diferente; não será sobrescrito")
        else:
            copy_new(source, final)
        asset.update(final=final_relative, approved_attempt=args.attempt)
    write_json(job_file(job, attempt["technical_report"]), report)
    attempt["technical_ok"] = report["ok"]
    attempt["reviews"].append({"decision": args.decision, "reviewer": args.reviewer,
                               "notes": args.notes, "created_at": now()})
    attempt["status"] = args.decision
    # Reviewing an older rejected attempt must not mask a newer pending result.
    if args.decision == "approved" or args.attempt == max(a["id"] for a in asset["attempts"]):
        asset["status"] = args.decision
    save_job(job, state)
    return {"job": state["id"], "status": state["status"], "asset": key,
            "asset_status": asset["status"]}, 0


def summary(args):
    output = Path(args.output).resolve(strict=True)
    index = read_json(output / "lote.json")
    rows = []
    # Include existing jobs even when a source was removed or changed between runs.
    for manifest in sorted(output.glob("imagem-*/job.json")):
        try:
            job, state = load_job(manifest.parent)
            row = {"job": state["id"], "label": state["label"], "assets": {}, "errors": []}
            for key in required_keys(state):
                asset = state["assets"][key]
                status = asset["status"]
                if status == "approved":
                    final = job_file(job, asset["final"])
                    kind, format_key = key_kind(key)
                    report = technical(final, kind, job_file(job, state["source"]["copy"]), format_key)
                    approved = next(a for a in asset["attempts"] if a["id"] == asset["approved_attempt"])
                    if not report["ok"] or report.get("sha256") != approved["sha256"]:
                        status = "needs-review"
                        row["errors"].append(f"{key}: final ausente, alterado ou tecnicamente inválido")
                row["assets"][key] = {"status": status, "attempts": len(asset["attempts"]),
                                       "final": str(job / asset["final"]) if status == "approved" else None}
            row["errors"].extend(delivery_errors(job, state))
            row["complete"] = (all(a["status"] == "approved" for a in row["assets"].values())
                               and not row["errors"])
        except (OSError, ValueError, KeyError, StopIteration) as error:
            row = {"job": manifest.parent.name, "label": manifest.parent.name,
                   "assets": {}, "complete": False, "errors": [str(error)]}
        rows.append(row)
    errors = [entry for entry in index["sources"] if entry["error"]]
    missing = {entry["job"] for entry in index["sources"] if entry["job"]} - {r["job"] for r in rows}
    errors.extend({"path": job, "error": "job.json ausente"} for job in sorted(missing))
    report = {"created_at": now(), "total_jobs": len(rows),
              "complete": sum(r["complete"] for r in rows),
              "pending": sum(not r["complete"] for r in rows), "source_errors": errors, "jobs": rows}
    write_json(output / "resumo.json", report)
    lines = ["# Lote de encartes", "", f"Concluídos: {report['complete']} | Pendentes: {report['pending']} | Erros de entrada: {len(errors)}", ""]
    for row in rows:
        label = row["label"].replace("\n", " ").replace("\r", " ")
        states = ", ".join(f"{key}: {value['status']} ({value['attempts']} tentativa(s))" for key, value in row["assets"].items())
        lines.append(f"- {label} — {row['job']}: {states or 'erro no manifest'}")
        lines.extend(f"  - {error}" for error in row["errors"])
    if errors:
        lines.extend(["", "## Erros de entrada", ""])
        lines.extend(f"- {entry['path']}: {entry['error']}" for entry in errors)
    if not rows and not errors:
        lines.extend(["Nenhuma imagem preparada. Conferir a pasta de entrada.", ""])
    write_text(output / "resumo.md", "\n".join(lines) + "\n")
    return {"report": str(output / "resumo.md"), "complete": report["complete"],
            "pending": report["pending"], "errors": len(errors)}, 2 if errors or report["pending"] or not rows else 0


def parser():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="command", required=True)
    prepare_cli = sub.add_parser("prepare", help="Inventariar e copiar fontes, preservando jobs existentes")
    prepare_cli.add_argument("--input", required=True)
    prepare_cli.add_argument("--output", required=True)
    prepare_cli.add_argument("--recursive", action="store_true")
    prepare_cli.set_defaults(run=prepare)
    crop_cli = sub.add_parser("crop", help="Recortar referência sem redimensionar ou remover fundo")
    crop_cli.add_argument("--job", required=True)
    crop_cli.add_argument("--box", nargs=4, type=int, required=True, metavar=("X", "Y", "WIDTH", "HEIGHT"))
    crop_cli.add_argument("--note", required=True)
    crop_cli.add_argument("--element", help="ID do elemento previsto no plano; omitir para recortar o selo")
    crop_cli.set_defaults(run=crop)
    check_cli = sub.add_parser("check", help="Conferir apenas requisitos técnicos")
    check_cli.add_argument("--file", required=True)
    check_cli.add_argument("--asset", choices=ASSETS, required=True)
    check_cli.add_argument("--format", choices=(*FORMATS, "master"))
    check_cli.add_argument("--element")
    check_cli.add_argument("--reference")
    check_cli.set_defaults(run=check)
    record_cli = sub.add_parser("record", help="Arquivar uma tentativa e seu prompt literal")
    record_cli.add_argument("--job", required=True)
    record_cli.add_argument("--asset", choices=ASSETS, required=True)
    record_cli.add_argument("--format", choices=(*FORMATS, "master"))
    record_cli.add_argument("--element")
    record_cli.add_argument("--file", required=True)
    record_cli.add_argument("--prompt-file", required=True)
    record_cli.set_defaults(run=record)
    review_cli = sub.add_parser("review", help="Registrar avaliação visual feita pelo agente ou usuário")
    review_cli.add_argument("--job", required=True)
    review_cli.add_argument("--asset", choices=ASSETS, required=True)
    review_cli.add_argument("--format", choices=(*FORMATS, "master"))
    review_cli.add_argument("--element")
    review_cli.add_argument("--attempt", type=int, required=True)
    review_cli.add_argument("--decision", choices=("approved", "retry", "needs-review"), required=True)
    review_cli.add_argument("--reviewer", choices=("agent", "user"), required=True)
    review_cli.add_argument("--notes", required=True)
    review_cli.set_defaults(run=review)
    summary_cli = sub.add_parser("summary", help="Consolidar finais e pendências, conferindo arquivos aprovados")
    summary_cli.add_argument("--output", required=True)
    summary_cli.set_defaults(run=summary)
    return cli


def main():
    args = parser().parse_args()
    try:
        result, code = args.run(args)
    except (OSError, ValueError, KeyError, Image.DecompressionBombError) as error:
        result, code = {"error": str(error)}, 1
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return code


if __name__ == "__main__":
    sys.exit(main())
