"""Stores behind a login, live, with the maintainer's test credentials.

    .venv/bin/python scripts/qa/remote/live_credentials.py [--env-file F] [--out DIR]

Reads ~/.config/sdv-dev/test-credentials.env (KEY=value lines; keep it
chmod 600, outside the repository) and checks each store it names, through the
backend CLI as the extension runs it (SDV_REMOTE_CREDENTIALS):

- anonymous: refused (else the store is not private: warning);
- with the credentials: opens, and the open report names their target;
- with a wrong secret: refused as "the credentials saved";
- the secret is in no output of any run.

    SDV_TEST_S3_URL, SDV_TEST_S3_KEY_ID, SDV_TEST_S3_SECRET       S3 keys
      [SDV_TEST_S3_ENDPOINT, SDV_TEST_S3_REGION]                    S3-compatible service
    SDV_TEST_HTTP_URL, SDV_TEST_HTTP_TOKEN [, SDV_TEST_HTTP_USER]   token, or user + password
    SDV_TEST_EARTHDATA_URL, SDV_TEST_EARTHDATA_TOKEN                token

Report: <out>/REPORT.md (default artefacts/qa/remote/live-credentials/<time>/).
No value of the file is printed or written. Exit: 0 passed, 1 a check failed,
3 warnings only, 125 no credentials (skipped).
"""

import argparse
import json
import os
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "python"))

from sdv_backend.remote import CREDENTIALS_ENV, credential_target  # noqa: E402

ENV_FILE = Path.home() / ".config" / "sdv-dev" / "test-credentials.env"


def read_env_file(path: Path) -> dict[str, str]:
    values = {}
    for line in path.read_text().splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            key, _, value = line.removeprefix("export ").partition("=")
            values[key.strip()] = value.strip().strip("'\"")
    return values


def stores(env: dict[str, str]) -> list[tuple[str, str, dict]]:
    """(name, URL, credentials) of each store the file names in full."""
    found = []
    url = env.get("SDV_TEST_S3_URL")
    if url and env.get("SDV_TEST_S3_KEY_ID") and env.get("SDV_TEST_S3_SECRET"):
        endpoint = env.get("SDV_TEST_S3_ENDPOINT", "").rstrip("/")
        if endpoint and url.startswith("s3://"):
            url = f"{endpoint}/{url.removeprefix('s3://')}"
        found.append(
            (
                "S3 keys",
                url,
                {
                    "kind": "s3",
                    "user": env["SDV_TEST_S3_KEY_ID"],
                    "secret": env["SDV_TEST_S3_SECRET"],
                    "region": env.get("SDV_TEST_S3_REGION", ""),
                },
            )
        )
    url = env.get("SDV_TEST_HTTP_URL")
    if url and env.get("SDV_TEST_HTTP_TOKEN"):
        user = env.get("SDV_TEST_HTTP_USER", "")
        kind = "basic" if user else "token"
        found.append(
            (
                f"HTTP {kind}",
                url,
                {"kind": kind, "user": user, "secret": env["SDV_TEST_HTTP_TOKEN"]},
            )
        )
    url = env.get("SDV_TEST_EARTHDATA_URL")
    if url and env.get("SDV_TEST_EARTHDATA_TOKEN"):
        found.append(
            (
                "Earthdata token",
                url,
                {"kind": "token", "secret": env["SDV_TEST_EARTHDATA_TOKEN"]},
            )
        )
    for _, url, credentials in found:
        credentials["target"] = credential_target(url)
    return found


def run_info(url: str, credentials: dict | None) -> tuple[dict, str, float]:
    """The backend's info of ``url``: (JSON, stdout + stderr, seconds)."""
    env = {k: v for k, v in os.environ.items() if k != CREDENTIALS_ENV}
    if credentials:
        env[CREDENTIALS_ENV] = json.dumps(credentials)
    start = time.monotonic()
    done = subprocess.run(
        [sys.executable, str(ROOT / "python" / "get_data_info.py"), "info", url],
        capture_output=True,
        text=True,
        env=env,
        timeout=600,
        check=False,
    )
    seconds = time.monotonic() - start
    try:
        data = json.loads(done.stdout.strip().splitlines()[-1])
    except (ValueError, IndexError):
        data = {"error": {"error": f"no JSON (exit {done.returncode})"}}
    return data, done.stdout + done.stderr, seconds


def error_of(data: dict) -> str:
    error = data.get("error")
    return str(error.get("error", "")) if isinstance(error, dict) else str(error or "")


def check(url: str, credentials: dict) -> list[tuple[str, str, str]]:
    """(check, PASS / WARN / FAIL, detail) of one store."""
    secret = credentials["secret"]
    target = credentials["target"]
    rows, outputs = [], []

    data, output, seconds = run_info(url, None)
    outputs.append(output)
    error = error_of(data)
    rows.append(
        ("anonymous: refused", "PASS", f"{error[:150]} ({seconds:.1f} s)")
        if "refused anonymous access" in error
        else ("anonymous: refused", "WARN", f"not refused: {error[:150] or 'opened'}")
    )

    data, output, seconds = run_info(url, credentials)
    outputs.append(output)
    result = data.get("result") or {}
    if result.get("used_engine"):
        groups = len(result.get("variables_flattened") or {})
        named = f"credentials of {target}" in output
        rows.append(
            (
                "with the credentials: opens",
                "PASS",
                f"{groups} group(s), {seconds:.1f} s",
            )
        )
        rows.append(
            (
                "open report names the target",
                "PASS" if named else "FAIL",
                f"`credentials of {target}`" + ("" if named else " not found"),
            )
        )
    else:
        rows.append(
            (
                "with the credentials: opens",
                "FAIL",
                f"{error_of(data)[:200]} ({seconds:.1f} s)",
            )
        )

    wrong = {**credentials, "secret": secret + "x"}
    data, output, seconds = run_info(url, wrong)
    outputs.append(output)
    error = error_of(data)
    rows.append(
        (
            "wrong secret: named as such",
            "PASS" if "refused the credentials" in error else "FAIL",
            f"{error[:150] or 'opened'} ({seconds:.1f} s)",
        )
    )

    leaked = any(secret in text or secret + "x" in text for text in outputs)
    rows.append(
        (
            "secret in no output",
            "FAIL" if leaked else "PASS",
            "found in an output" if leaked else f"{len(outputs)} runs",
        )
    )
    # A detail never carries the secret, even if a server echoes it
    return [(c, s, d.replace(secret, "***")) for c, s, d in rows]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--env-file", type=Path, default=ENV_FILE)
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()

    if not args.env_file.is_file():
        print(f"SUMMARY: skipped: no {args.env_file}")
        return 125
    if args.env_file.stat().st_mode & 0o077:
        print(f"Warning: {args.env_file} can be read by other users (chmod 600 it)")
    found = stores(read_env_file(args.env_file))
    if not found:
        print(f"SUMMARY: skipped: no complete store entry in {args.env_file}")
        return 125

    out = args.out or ROOT / "artefacts" / "qa" / "remote" / "live-credentials" / (
        datetime.now().strftime("%Y%m%d-%H%M%S")
    )
    out.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Stores behind a login (live)",
        "",
        f"{datetime.now():%Y-%m-%d %H:%M}, {sys.executable}",
        "",
    ]
    statuses = []
    for name, url, credentials in found:
        print(f"{name}: {url}", flush=True)
        rows = check(url, credentials)
        lines += [
            f"## {name}",
            "",
            f"`{url}` (target `{credentials['target']}`)",
            "",
            "| Check | Result | Detail |",
            "| --- | --- | --- |",
        ]
        for row in rows:
            print(f"  {row[1]:4}  {row[0]}: {row[2]}", flush=True)
            lines.append("| " + " | ".join(row) + " |")
            statuses.append(row[1])
        lines.append("")
    (out / "REPORT.md").write_text("\n".join(lines))

    summary = (
        f"{statuses.count('PASS')} passed, {statuses.count('WARN')} warnings, "
        f"{statuses.count('FAIL')} failed, {len(found)} store(s); {out / 'REPORT.md'}"
    )
    print(f"SUMMARY: {summary}")
    return 1 if "FAIL" in statuses else 3 if "WARN" in statuses else 0


if __name__ == "__main__":
    sys.exit(main())
