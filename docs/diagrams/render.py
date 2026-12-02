#!/usr/bin/env python3
"""Render UML locally with the pinned PlantUML version; never connects to a DB."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import xml.etree.ElementTree as ET

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VERSION = "1.2025.10"


def check_sources():
    manifest = json.loads((HERE / "source-map.json").read_text())
    for entry in manifest["sources"]:
        data = (ROOT / entry["path"]).read_bytes()
        if hashlib.sha256(data).hexdigest() != entry["sha256"]:
            raise ValueError(f"Source changed since documented revision: {entry['path']}")
    diagrams = sorted((HERE / "source").glob("[0-9]*.puml"))
    if len(diagrams) != 11:
        raise ValueError(f"Expected 11 diagrams, found {len(diagrams)}")
    if {p.stem for p in diagrams} != {d["id"] for d in manifest["diagrams"]}:
        raise ValueError("Diagram IDs differ from source-map.json")
    for path in diagrams:
        source = path.read_text()
        if source.count("@startuml") != 1 or source.count("@enduml") != 1:
            raise ValueError(f"Unbalanced diagram: {path.name}")
        if "!include _style.puml" not in source or "!includeurl" in source.lower():
            raise ValueError(f"Unexpected include: {path.name}")
    entities = re.findall(r"<<entity: (\w+)>>", "\n".join(p.read_text() for p in diagrams))
    schema = "\n".join((ROOT / entry["path"]).read_text() for entry in manifest["sources"]
                       if entry["path"].startswith("migrations/"))
    tables = re.findall(r"CREATE TABLE (?:IF NOT EXISTS )?(\w+)\s*\(", schema)
    if len(entities) != 16 or set(entities) != set(tables):
        raise ValueError("Entity classes differ from the 16 schema tables")
    documented = re.findall(r"^### ((?:ST|AU)-\d\d) —", (HERE / "use-cases.md").read_text(), re.M)
    depicted = re.findall(r'usecase "((?:ST|AU)-\d\d)\\n', "\n".join(p.read_text() for p in diagrams))
    if len(documented) != 25 or set(documented) != set(depicted):
        raise ValueError("Detailed use cases differ between prose and diagrams")
    return manifest, diagrams


def check_links():
    count = 0
    for path in HERE.glob("*.md"):
        for target in re.findall(r"!?\[[^\]]*\]\(([^)]+)\)", path.read_text()):
            if "://" in target or target.startswith("#"):
                continue
            local = target.split("#", 1)[0]
            destination = (path.parent / local).resolve()
            # verification.json is the output of this same command.
            pending_report = destination == HERE / "verification.json" and not args.verify_only
            if local and not destination.exists() and not pending_report:
                raise ValueError(f"Broken link in {path.name}: {target}")
            count += 1
    return count


def verify(manifest, diagrams):
    artifacts = []
    for diagram in diagrams:
        svg = HERE / "svg" / (diagram.stem + ".svg")
        png = HERE / "png" / (diagram.stem + ".png")
        svg_bytes, png_bytes = svg.read_bytes(), png.read_bytes()
        tree = ET.fromstring(svg_bytes)
        visible = " ".join(tree.itertext())
        if "Syntax Error" in visible or tree.tag != "{http://www.w3.org/2000/svg}svg":
            raise ValueError(f"Invalid rendered SVG: {svg.name}")
        if png_bytes[:8] != b"\x89PNG\r\n\x1a\n":
            raise ValueError(f"Invalid PNG: {png.name}")
        width, height = struct.unpack(">II", png_bytes[16:24])
        if min(width, height) < 400:
            raise ValueError(f"PNG unexpectedly small: {png.name}")
        artifacts.append({
            "id": diagram.stem,
            "sourceSha256": hashlib.sha256(diagram.read_bytes()).hexdigest(),
            "svgSha256": hashlib.sha256(svg_bytes).hexdigest(),
            "pngSha256": hashlib.sha256(png_bytes).hexdigest(),
            "svgSize": [tree.attrib["width"], tree.attrib["height"]],
            "pngSize": [width, height],
        })
    report = {
        "sourceRevision": manifest["revision"],
        "sourceFilesVerified": len(manifest["sources"]),
        "plantumlVersion": VERSION,
        "styleSha256": hashlib.sha256((HERE / "source/_style.puml").read_bytes()).hexdigest(),
        "entityClassesVerified": 16,
        "detailedUseCasesVerified": 25,
        "localLinksVerified": check_links(),
        "diagramCount": len(diagrams),
        "artifacts": artifacts,
        "scope": "Documentation syntax, source hashes, local links and rendered artifacts only; no product/DB tests.",
    }
    report_path = HERE / "verification.json"
    if args.verify_only:
        saved = json.loads(report_path.read_text())
        if report != saved:
            raise ValueError("Artifacts or links changed; render again to refresh verification.json")
    else:
        report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(f"PASS: {len(diagrams)} sources, 11 SVG, 11 PNG, {len(manifest['sources'])} source hashes, {report['localLinksVerified']} local links")


def main():
    manifest, diagrams = check_sources()
    if not args.verify_only:
        if not args.jar or not args.jar.is_file():
            raise ValueError("Provide --jar /absolute/path/plantuml-1.2025.10.jar")
        if not shutil.which("java") or not shutil.which("dot"):
            raise ValueError("Java and Graphviz (dot) must be on PATH")
        command = ["java", "-Djava.awt.headless=true", "-jar", str(args.jar.resolve())]
        version = subprocess.run(command + ["-version"], check=True, capture_output=True, text=True).stdout
        if not re.search(r"PlantUML version " + re.escape(VERSION) + r"\b", version):
            raise ValueError(f"Expected PlantUML {VERSION}")
        inputs = [str(p) for p in diagrams]
        environment = dict(os.environ, PLANTUML_LIMIT_SIZE="8192")
        base = command + ["-charset", "UTF-8", "-failfast2"]
        subprocess.run(base + ["-checkonly"] + inputs, check=True, env=environment)
        for kind in ("svg", "png"):
            output = HERE / kind
            output.mkdir(exist_ok=True)
            subprocess.run(base + [f"-t{kind}", "-Sdpi=160", "-o", str(output)] + inputs,
                           check=True, env=environment)
    verify(manifest, diagrams)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jar", type=Path)
    parser.add_argument("--verify-only", action="store_true")
    args = parser.parse_args()
    try:
        main()
    except (ValueError, OSError, KeyError, subprocess.CalledProcessError, ET.ParseError) as error:
        print(f"FAIL: {error}", file=sys.stderr)
        sys.exit(1)
