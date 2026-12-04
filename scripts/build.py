"""Execute the trusted repository's TOML build pipeline (Python 3.11+)."""
import argparse
import shutil
import subprocess
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--skip-install", action="store_true")
    args = parser.parse_args()
    with (ROOT / "build.toml").open("rb") as handle:
        cfg = tomllib.load(handle)["build"]
    stages = ("test", "bundle") if args.skip_install else ("install", "test", "bundle")
    for stage in stages:
        command = cfg[stage]
        if not isinstance(command, list) or not command or not all(isinstance(x, str) for x in command):
            raise SystemExit(f"Invalid build stage: {stage}")
        executable = shutil.which(command[0])
        if not executable:
            raise SystemExit(f"Executable not found: {command[0]}")
        print(f"[{stage}] {' '.join(command)}", flush=True)
        subprocess.run([executable, *command[1:]], cwd=ROOT, check=True)
    artifact = (ROOT / cfg["artifact"]).resolve()
    if not artifact.is_relative_to(ROOT) or not artifact.is_file():
        raise SystemExit("Expected artifact is missing or outside the repository")
    print(f"Built: {artifact.relative_to(ROOT)} ({artifact.stat().st_size:,} bytes)")

if __name__ == "__main__":
    main()
