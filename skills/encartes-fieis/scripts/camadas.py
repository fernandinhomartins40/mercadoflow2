#!/usr/bin/env python3
"""Layer plans, exact-size exports and deterministic previews; no image generation."""

import argparse
import json
import math
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

from encartes import (FORMATS, composition_errors, delivery_errors, job_file, key_kind, load_job, now,
                      read_json, required_keys, save_job, sha256, technical, write_json)


def validate_plan(plan):
    if not isinstance(plan, dict) or not isinstance(plan.get("elements"), list):
        raise ValueError("Plano deve conter a lista elements")
    ids = []
    for element in plan["elements"]:
        identifier = element.get("id", "")
        if not isinstance(identifier, str) or not re.fullmatch(r"[a-z0-9][a-z0-9-]{0,63}", identifier):
            raise ValueError("ID de elemento inválido")
        if not isinstance(element.get("description"), str) or not element["description"].strip():
            raise ValueError("Cada elemento precisa de uma descrição visual")
        if identifier in ids:
            raise ValueError("IDs de elementos devem ser únicos")
        ids.append(identifier)
    if set(plan.get("formats", {})) != set(FORMATS):
        raise ValueError("Plano deve cobrir exatamente story, post, square, a4 e tv")
    for key, size in FORMATS.items():
        layout = plan["formats"][key]
        if (layout.get("width"), layout.get("height")) != size:
            raise ValueError(f"Dimensões incorretas no plano de {key}: esperado {size}")
        layers = layout.get("layers")
        if not isinstance(layers, list) or {layer.get("id") for layer in layers} != set(ids):
            raise ValueError(f"{key}: todas as camadas analisadas devem estar representadas")
        for layer in layers:
            for name, lower, upper in (("cx", -1, 2), ("cy", -1, 2), ("width", 0.001, 3),
                                       ("rotation", -360, 360), ("opacity", 0, 1)):
                value = layer.get(name)
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not lower <= value <= upper:
                    raise ValueError(f"{key}/{layer.get('id')}: {name} fora do intervalo {lower}..{upper}")
    return ids


def plan_job(args):
    job, state = load_job(args.job)
    plan = read_json(args.file)
    identifiers = validate_plan(plan)
    existing = state.get("layer_plan")
    # The original is the only authoritative source. A new layout invalidates
    # previews/review while preserving every approved image and previous plan.
    if existing and read_json(job_file(job, existing["file"])) == plan:
        return {"plan": str(job / existing["file"]), "unchanged": True}, 0
    number = 1
    while (job / f"referencias/plano-camadas-{number:03}.json").exists():
        number += 1
    relative = f"referencias/plano-camadas-{number:03}.json"
    write_json(job / relative, plan)
    state["layer_plan"] = {"file": relative, "sha256": sha256(job / relative),
                           "element_ids": identifiers, "created_at": now()}
    for identifier in identifiers:
        state["assets"].setdefault("elemento-" + identifier, {"status": "pending", "attempts": []})
    if state.get("composition"):
        state.setdefault("composition_history", []).append(state.pop("composition"))
    if state.get("delivery"):
        state.setdefault("delivery_history", []).append(state.pop("delivery"))
    save_job(job, state)
    return {"plan": str(job / relative), "elements": identifiers,
            "required_assets": list(required_keys(state))}, 0


def export_size(args):
    """Normalize a near-matching generated base; never stretch another aspect ratio."""
    source = Path(args.file).resolve(strict=True)
    output = Path(args.output).resolve()
    if source == output or output.exists():
        raise ValueError("Preservar a geração; escolher uma saída nova para o export")
    width, height = FORMATS[args.format]
    with Image.open(source) as image:
        if image.format != "PNG" or getattr(image, "n_frames", 1) != 1:
            raise ValueError("Exportar apenas uma geração PNG estática")
        alpha = image.convert("RGBA").getchannel("A")
        if alpha.getextrema() != (255, 255):
            raise ValueError("A base precisa estar opaca antes do export")
        error = abs((image.width / image.height) / (width / height) - 1)
        if error > 0.005:
            raise ValueError("Proporção difere mais de 0,5%; gerar a composição no formato correto antes de exportar")
        source_size = image.size
        # Uniform scaling plus sub-percent edge trim for generator rounding.
        # No non-uniform resizing, color changes, object edits or stretching.
        normalized = ImageOps.fit(image.convert("RGB"), (width, height), method=Image.Resampling.LANCZOS)
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("xb") as stream:
            normalized.save(stream, format="PNG", dpi=(300, 300) if args.format == "a4" else (96, 96))
    metadata = {"source": str(source), "source_sha256": sha256(source), "source_size": list(source_size),
                "target_size": [width, height], "format": args.format,
                "operation": "uniform-scale-and-near-ratio-edge-trim", "created_at": now()}
    write_json(output.with_suffix(".export.json"), metadata)
    return {"file": str(output), "size": [width, height]}, 0


def verified_assets(job, state):
    paths, hashes = {}, {}
    for key in required_keys(state):
        asset = state["assets"][key]
        if asset["status"] != "approved":
            raise ValueError("Aprovar antes de compor: " + key)
        path = job_file(job, asset["final"])
        kind, format_key = key_kind(key)
        report = technical(path, kind, job_file(job, state["source"]["copy"]), format_key)
        approved = next(a for a in asset["attempts"] if a["id"] == asset["approved_attempt"])
        if not report["ok"] or report.get("sha256") != approved["sha256"]:
            raise ValueError("Asset final inválido ou alterado: " + key)
        paths[key], hashes[key] = path, report["sha256"]
    return paths, hashes


def compose(args):
    job, state = load_job(args.job)
    if not state.get("layer_plan"):
        raise ValueError("Definir o plano de camadas antes de compor")
    stored_plan = state["layer_plan"]
    plan_file = job_file(job, stored_plan["file"])
    if sha256(plan_file) != stored_plan["sha256"]:
        raise ValueError("Plano alterado fora do histórico")
    plan = read_json(plan_file)
    validate_plan(plan)
    paths, hashes = verified_assets(job, state)
    # Derived previews are versioned; never overwrite an approved composition.
    number = 1
    while (job / f"previas/composicao-{number:03}").exists():
        number += 1
    preview_root = job / f"previas/composicao-{number:03}"
    preview_root.mkdir(parents=True)
    manifest = {"version": 1, "kind": "mercadoflow-layered-theme", "created_at": now(),
                "source_sha256": state["source"]["sha256"], "plan_sha256": stored_plan["sha256"],
                "seal": "selo.png", "elements": plan["elements"], "formats": {}}
    previews = {}
    for key, (width, height) in FORMATS.items():
        with Image.open(paths["fundo-" + key]) as base:
            canvas = base.convert("RGBA")
        layout = {"width": width, "height": height, "base": f"fundo-{key}.png", "layers": []}
        for z_index, layer in enumerate(plan["formats"][key]["layers"]):
            identifier = layer["id"]
            with Image.open(paths["elemento-" + identifier]) as original:
                content = original.convert("RGBA")
            scaled_width = max(1, round(layer["width"] * width))
            scaled_height = max(1, round(content.height * scaled_width / content.width))
            if max(scaled_width, scaled_height) > 2 * max(width, height):
                raise ValueError(f"Elemento {identifier} grande demais no layout de {key}; revisar o plano")
            intrinsic_size = content.size
            content = content.resize((scaled_width, scaled_height), Image.Resampling.LANCZOS)
            if layer["opacity"] != 1:
                content.putalpha(content.getchannel("A").point(lambda value: round(value * layer["opacity"])))
            if layer["rotation"]:
                content = content.rotate(-layer["rotation"], Image.Resampling.BICUBIC, expand=True)
            left = round(layer["cx"] * width - content.width / 2)
            top = round(layer["cy"] * height - content.height / 2)
            canvas.alpha_composite(content, (left, top))
            layout["layers"].append({**layer, "file": f"elementos/{identifier}.png",
                                      "intrinsic_size": list(intrinsic_size), "z_index": z_index,
                                      "anchor": "center", "fit": "proportional"})
        preview = preview_root / f"fundo-{key}-composto.png"
        canvas.convert("RGB").save(preview, dpi=(300, 300) if key == "a4" else (96, 96))
        layout["preview"] = str(preview.relative_to(job)).replace("\\", "/")
        previews[key] = {"file": layout["preview"], "sha256": sha256(preview)}
        manifest["formats"][key] = layout
    manifest_path = job / "finais/composicao.json"
    if manifest_path.exists():
        # Preserve the old manifest alongside its versioned previews.
        previous_path = job / f"previas/composicao-{number:03}/manifest-anterior.json"
        previous_path.write_bytes(manifest_path.read_bytes())
    write_json(manifest_path, manifest)
    if state.get("composition"):
        state.setdefault("composition_history", []).append(state["composition"])
    state["composition"] = {"file": "finais/composicao.json", "sha256": sha256(manifest_path),
                            "previews": previews, "asset_hashes": hashes,
                            "status": "generated", "reviews": [], "created_at": now()}
    save_job(job, state)
    return {"manifest": str(manifest_path), "previews": previews,
            "next": "Abrir as cinco prévias e registrar review da composição"}, 0


def review_composition(args):
    if not args.notes.strip():
        raise ValueError("Registrar a comparação das cinco prévias com a referência")
    job, state = load_job(args.job)
    errors = composition_errors(job, state)
    errors = [error for error in errors if error != "Composição montada ainda não aprovada visualmente"]
    if errors:
        raise ValueError("; ".join(errors))
    verified_assets(job, state)
    composition = state["composition"]
    composition["reviews"].append({"decision": args.decision, "notes": args.notes,
                                    "reviewer": args.reviewer, "created_at": now()})
    composition["status"] = args.decision
    save_job(job, state)
    return {"job": state["id"], "status": state["status"], "composition": args.decision}, 0


def placed_layer(path, transform, size, allow_clip=True):
    """Place an existing generated graphic on a transparent full-art canvas."""
    width, height = size
    with Image.open(path) as image:
        content = image.convert("RGBA")
    scaled_width = max(1, round(transform["width"] * width))
    scaled_height = max(1, round(content.height * scaled_width / content.width))
    if max(scaled_width, scaled_height) > 2 * max(size):
        raise ValueError("Objeto grande demais para o canvas; revisar o layout interno")
    content = content.resize((scaled_width, scaled_height), Image.Resampling.LANCZOS)
    opacity = transform.get("opacity", 1)
    if opacity != 1:
        content.putalpha(content.getchannel("A").point(lambda value: round(value * opacity)))
    if transform.get("rotation", 0):
        content = content.rotate(-transform["rotation"], Image.Resampling.BICUBIC, expand=True)
    left = round(transform["cx"] * width - content.width / 2)
    top = round(transform["cy"] * height - content.height / 2)
    bounds = content.getchannel("A").getbbox()
    if not allow_clip and bounds and (left + bounds[0] < 0 or top + bounds[1] < 0
                                      or left + bounds[2] > width or top + bounds[3] > height):
        raise ValueError("Selo seria cortado pelo canvas; ajustar seu layout antes de entregar")
    target = Image.new("RGBA", size, (0, 0, 0, 0))
    target.alpha_composite(content, (left, top))
    return target


def validate_simple_plan(plan):
    validate_plan(plan)
    for element in plan["elements"]:
        if type(element.get("animated")) is not bool:
            raise ValueError("Marcar animated=true/false em cada componente interno; apenas objetos soltos são animáveis")
    for key, layout in plan["formats"].items():
        seal = layout.get("seal")
        if not isinstance(seal, dict):
            raise ValueError("Definir a posição do selo antes de exportar: " + key)
        for name, lower, upper in (("cx", 0, 1), ("cy", 0, 1), ("width", 0.001, 1),
                                   ("rotation", -360, 360), ("opacity", 0.01, 1)):
            value = seal.get(name)
            if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or not lower <= value <= upper:
                raise ValueError("Transformação do selo inválida: " + key + "/" + name)
    return {element["id"]: element["animated"] for element in plan["elements"]}


def deliver(args):
    job, state = load_job(args.job)
    if not state.get("layer_plan"):
        raise ValueError("Analisar o fundo estático e os elementos antes de exportar")
    plan_file = job_file(job, state["layer_plan"]["file"])
    if sha256(plan_file) != state["layer_plan"]["sha256"]:
        raise ValueError("Plano alterado fora do histórico")
    plan = read_json(plan_file)
    animated = validate_simple_plan(plan)
    paths, hashes = verified_assets(job, state)
    number = 1
    while (job / f"entrega/versao-{number:03}").exists():
        number += 1
    root = job / f"entrega/versao-{number:03}"
    root.mkdir(parents=True)
    files, previews = {}, {}
    for key, size in FORMATS.items():
        with Image.open(paths["fundo-" + key]) as image:
            background = image.convert("RGBA")
        overlay = Image.new("RGBA", size, (0, 0, 0, 0))
        for layer in plan["formats"][key]["layers"]:
            placed = placed_layer(paths["elemento-" + layer["id"]], layer, size)
            target = overlay if animated[layer["id"]] else background
            target.alpha_composite(placed)
        seal = placed_layer(paths["selo"], plan["formats"][key]["seal"], size, allow_clip=False)
        roles = {"fundo": background, "elementos": overlay, "selo": seal}
        for role, image in roles.items():
            path = root / key / (role + ".png")
            path.parent.mkdir(parents=True, exist_ok=True)
            image.save(path, format="PNG", dpi=(300, 300) if key == "a4" else (96, 96))
            if path.stat().st_size > 25 * 1024 * 1024:
                raise ValueError("Camada exportada excede 25 MB: " + str(path))
            files[key + "/" + role] = {"file": path.relative_to(job).as_posix(), "sha256": sha256(path),
                                       "width": size[0], "height": size[1], "x": 0, "y": 0,
                                       "scale": 1, "animated": role == "elementos" and any(animated.values())}
        preview = Image.alpha_composite(Image.alpha_composite(background, overlay), seal)
        path = root / "previas" / (key + ".png")
        path.parent.mkdir(parents=True, exist_ok=True)
        preview.convert("RGB").save(path)
        previews[key] = {"file": path.relative_to(job).as_posix(), "sha256": sha256(path)}
    instructions = """# Fundo + elementos + selo

Cada pasta de formato contém somente três PNGs, todos no tamanho completo da arte:
1. fundo.png — fundo estático com arcos, texturas e desenho de fundo.
2. elementos.png — somente os elementos soltos que poderão ser animados, já posicionados, com transparência no restante.
3. selo.png — selo 3D já posicionado, com transparência no restante.

Sobrepor nessa ordem, todos em X=0, Y=0, escala 100%, preservando o canvas inteiro do PNG. Não recortar as margens transparentes nem ajustar ao contorno do objeto. Somente elementos.png recebe animação por padrão.

Story 1080×1920; Post 1080×1350; Quadrado 1080×1080; A4 2480×3508; TV 1920×1080.
"""
    (root / "LEIA-ME.md").write_text(instructions, encoding="utf-8")
    if state.get("delivery"):
        state.setdefault("delivery_history", []).append(state["delivery"])
    state["delivery"] = {"contract": "three-full-canvas-layers-v1", "root": root.relative_to(job).as_posix(),
                         "status": "generated", "plan_sha256": state["layer_plan"]["sha256"],
                         "asset_hashes": hashes, "files": files, "previews": previews,
                         "reviews": [], "created_at": now()}
    save_job(job, state)
    return {"root": str(root), "pngs": len(files), "previews": previews,
            "next": "Abrir as cinco prévias e registrar review-delivery"}, 0


def review_delivery(args):
    if not args.notes.strip():
        raise ValueError("Registrar a conferência do alinhamento e da separação estático/animável")
    job, state = load_job(args.job)
    errors = [error for error in delivery_errors(job, state) if error != "Entrega alinhada ainda não aprovada visualmente"]
    if errors:
        raise ValueError("; ".join(errors))
    verified_assets(job, state)
    state["delivery"]["reviews"].append({"decision": args.decision, "reviewer": args.reviewer,
                                          "notes": args.notes, "created_at": now()})
    state["delivery"]["status"] = args.decision
    save_job(job, state)
    return {"job": state["id"], "status": state["status"], "delivery": args.decision}, 0


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    sub = cli.add_subparsers(dest="command", required=True)
    plan_cli = sub.add_parser("plan", help="Registrar elementos e layouts dos cinco formatos")
    plan_cli.add_argument("--job", required=True)
    plan_cli.add_argument("--file", required=True)
    plan_cli.set_defaults(run=plan_job)
    export_cli = sub.add_parser("export", help="Exportar base quase proporcional nas dimensões exatas")
    export_cli.add_argument("--file", required=True)
    export_cli.add_argument("--output", required=True)
    export_cli.add_argument("--format", choices=FORMATS, required=True)
    export_cli.set_defaults(run=export_size)
    compose_cli = sub.add_parser("compose", help="Montar cinco prévias sem fundir os PNGs de origem")
    compose_cli.add_argument("--job", required=True)
    compose_cli.set_defaults(run=compose)
    deliver_cli = sub.add_parser("deliver", help="Exportar fundo, elementos e selo já alinhados nos cinco formatos")
    deliver_cli.add_argument("--job", required=True)
    deliver_cli.set_defaults(run=deliver)
    review_delivery_cli = sub.add_parser("review-delivery", help="Conferir as três camadas de cada formato")
    review_delivery_cli.add_argument("--job", required=True)
    review_delivery_cli.add_argument("--decision", choices=("approved", "retry", "needs-review"), required=True)
    review_delivery_cli.add_argument("--reviewer", choices=("agent", "user"), required=True)
    review_delivery_cli.add_argument("--notes", required=True)
    review_delivery_cli.set_defaults(run=review_delivery)
    review_cli = sub.add_parser("review", help="Registrar a conferência visual da composição completa")
    review_cli.add_argument("--job", required=True)
    review_cli.add_argument("--decision", choices=("approved", "retry", "needs-review"), required=True)
    review_cli.add_argument("--reviewer", choices=("agent", "user"), required=True)
    review_cli.add_argument("--notes", required=True)
    review_cli.set_defaults(run=review_composition)
    args = cli.parse_args()
    try:
        result, code = args.run(args)
    except (OSError, ValueError, KeyError, TypeError, StopIteration, Image.DecompressionBombError) as error:
        result, code = {"error": str(error)}, 1
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return code


if __name__ == "__main__":
    sys.exit(main())
