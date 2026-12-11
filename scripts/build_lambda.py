"""Build dist/boq-lambda.zip for AWS Lambda (Python 3.13, x86_64).

Run from the project root, on any OS:   python scripts/build_lambda.py
Wheels are downloaded for Linux, so the zip works on Lambda even when built on Windows.
"""
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "dist" / "package"
ZIP = ROOT / "dist" / "boq-lambda.zip"
DEPS = ["pydantic>=2.7", "pymupdf>=1.24", "google-genai>=1.0", "python-dotenv>=1.0",
        "fastapi>=0.110", "python-multipart>=0.0.9", "mangum>=0.17"]

shutil.rmtree(ROOT / "dist", ignore_errors=True)
BUILD.mkdir(parents=True)
subprocess.run(
    [sys.executable, "-m", "pip", "install", "--quiet", "--target", str(BUILD),
     "--platform", "manylinux2014_x86_64", "--implementation", "cp", "--python-version", "3.13",
     "--only-binary=:all:", *DEPS],
    check=True,
)
shutil.copytree(ROOT / "src" / "boq", BUILD / "src" / "boq", ignore=shutil.ignore_patterns("__pycache__"))
shutil.copy(ROOT / "lambda_handler.py", BUILD / "lambda_handler.py")

with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(BUILD.rglob("*")):
        if f.is_file() and "__pycache__" not in f.parts and not f.name.endswith(".pyc"):
            z.write(f, f.relative_to(BUILD))
unzipped = sum(f.stat().st_size for f in BUILD.rglob("*") if f.is_file())
print(f"{ZIP}: {ZIP.stat().st_size/1e6:.1f} MB zipped, {unzipped/1e6:.1f} MB unzipped")