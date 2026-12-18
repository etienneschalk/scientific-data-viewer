#!/usr/bin/env bash
# =============================================================================
# Scientific Data Viewer - paranoia.sh
# =============================================================================
# Every automated check that stands between a commit and the users, in one
# run, then a publication readiness report. Nothing is published, tagged or
# committed: run ./publish.sh afterwards.
#
#   release docs  version, CHANGELOG, release notes, PR summary, links, README
#                 and architecture diagrams in sync (and regenerated identically), Marketplace / Open VSX versions
#   code          pre-commit on all files (prettier, eslint, tsc, ruff, secrets...)
#   build         clean compile, .vsix package
#   package       .vsix contents (nothing missing, nothing leaked) and the
#                 packaged Python backend run on sample files
#   tests         sample data regenerated, pytest, npm test (VS Code), golden
#                 snapshots
#   regression    backend info / plots / ~100 plot scenarios (with the issue
#                 #117 gallery cases) vs the last release,
#                 real webview in headless Chromium, e2e suites in a real VS Code
#                 on the packaged extension
#   users         uv environment change; migration from every older release
#                 to this one, played as a user (environment rebuilt or kept as
#                 ENVIRONMENT_REVISION says, settings kept, file shown); failed
#                 and interrupted rebuilds; screenshots, CI status
#   dependencies  npm audit, third step: a new advisory fails the CI, so it is
#                 found before the long steps run
#   extras        not checks, but useful before a release: the demo video, the
#                 slide decks (--full-with-extras only)
#
# Usage: ./paranoia.sh [options]
#   --quick            npm audit, static checks, build, package, unit tests (~5 min)
#   --standard         (default) + golden snapshots, backend vs last release, webview
#                      harness, CI status (~20 min)
#   --full             + e2e suites, migration from every release, upgrade
#                      failure modes, screenshots (~45 min). Only a full run
#                      can conclude READY.
#   --full-with-extras + extras, not checks: the demo video, the slides (~55 min). Same
#                      verdict as --full; a --full run lists the extras as
#                      EXTRA, not run, without lowering its verdict
#   --only a,b         run only these steps (ids: --list)
#   --skip a,b         skip these steps
#   --baseline <ref>   last release to compare with (default: newest v* tag
#                      other than the current version)
#   --out <dir>        run folder (default: artefacts/paranoia/<date-time>)
#   --list             list the steps and exit
#   -v, --verbose      show the output of each step (always in logs/<step>.log)
#   -h, --help         this help
#
# Writes <run>/REPORT.md (verdict, table of checks, failures with the end of
# their logs, what is left to do by hand) and <run>/logs/; artefacts/paranoia/latest
# points at the last run. Exit code 1 when a check failed, else 0.
#
# Needs: Node 22 (nvm), the repository .venv (Python 3.13, see setup.sh),
# pre-commit. Default profile: Chromium (Playwright). --full: uv, a display
# (or xvfb-run). Every output goes to artefacts/ (git-ignored): sample data,
# golden snapshots, screenshots, the .vsix of older releases, rebuilt from their
# tags (scripts/release-vsix.sh) into artefacts/vsix-releases/ when missing.
# Fixes of the pre-commit hooks are saved to <run>/pre-commit.patch, not applied.
# Env: PARANOIA_PYTHON (tooling, pytest: .venv/bin/python), SDV_PYTHON
# (backend interpreter of the QA harnesses, see scripts/qa/README.md),
# SDV_NO_KERCHUNK_PYTHON (e2e S2; default: SDV_PYTHON, or artefacts/backend-env
# when SDV_PYTHON has kerchunk),
# PARANOIA_MIGRATION_FROM (releases to migrate from, e.g. "0.12.1"; default:
# the last patch of each minor release from PARANOIA_MIGRATION_MIN=0.12.1 on).
# =============================================================================

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT" || exit 2

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
DIM='\033[2m'
NC='\033[0m'
[ -t 1 ] || { RED=''; GREEN=''; YELLOW=''; BLUE=''; DIM=''; NC=''; }

# id|profile|area|title|limit — run in this order; a profile includes the ones
# before it. limit: seconds after which the step is stopped and fails (a hung
# VS Code once blocked a run for 90 min): about 4x its duration in the run of
# 2026-10-31, 5 min at least; more for the steps that download on a fresh
# machine (env, pre-commit, npm-test) and for the sandbox steps (migration,
# upgrade: each sandbox run also has its own limit, SANDBOX_LIMIT_S)
STEPS=(
    "env|quick|Setup|Tools and versions|600"
    "git|quick|Setup|Repository state|300"
    "npm-audit|quick|Dependencies|npm audit (early: the CI fails on it)|300"
    "release|quick|Release|Version and release documents|300"
    "readme|quick|Release|README.md matches its generator|300"
    "architecture|quick|Release|Architecture diagrams match the code|300"
    "docs|quick|Release|Documentation: links, anchors and repository paths resolve|300"
    "uv-env|quick|Users|uv environment change since the last release|300"
    "pre-commit|quick|Code|pre-commit on all files|900"
    "compile|quick|Build|Clean compile|300"
    "package|quick|Build|Package the .vsix|300"
    "vsix|quick|Package|.vsix contents|300"
    "sample-data|quick|Tests|Sample data regenerated|300"
    "prototypes|quick|Tests|Prototype scripts still run|300"
    "vsix-backend|quick|Package|Packaged backend on sample files|600"
    "pytest|quick|Tests|Python tests (pytest)|600"
    "npm-test|quick|Tests|Extension tests in VS Code (npm test)|900"
    "qa-baseline|standard|Regression|Checkout of the last release|300"
    "golden|standard|Regression|Golden snapshots of the backend|600"
    "qa-fixtures|standard|Regression|Hostile QA fixtures|300"
    "qa-info|standard|Regression|Backend info vs last release|600"
    "qa-plot|standard|Regression|Every variable plotted vs last release|1500"
    "qa-scen|standard|Regression|Plot-option scenarios vs last release|300"
    "qa-webview|standard|Regression|Real webview in headless Chromium|1200"
    "ci|standard|Release|CI status of this commit|300"
    "qa-e2e|full|Regression|End-to-end suites in VS Code (packaged extension)|1500"
    "walkthrough|full|Users|Getting Started walkthrough: every path to a first plot, fresh VS Code|1800"
    "remote-live|full|Users|Stores behind a login, live, with the test credentials (optional without them)|900"
    "migration|full|Users|Migration from every release (uv environment, settings, viewer)|3600"
    "upgrade|full|Users|Failed and interrupted environment rebuilds|2400"
    "screenshots|full|Users|Viewer screenshots|1200"
    "cockpit|full|Users|Cockpit view in a fresh VS Code: first check, a tile, Copy Diagnostics, status bar|600"
    "demo-video|full-with-extras|Extras|Demo video: first use filmed in a fresh VS Code, then edited|1800"
    "slides|full-with-extras|Extras|Slide decks: remote tour screenshots, basemap pictures, decks built|1200"
)

PROFILE=standard
ONLY=""
SKIP_LIST=""
BASELINE=""
OUT=""
VERBOSE=false
ARGS=("$@")

usage() { awk 'NR > 1 && /^set -uo pipefail/ { exit } NR > 1' "$0" | sed 's/^# \{0,1\}//'; }

while [ $# -gt 0 ]; do
    case "$1" in
        --quick) PROFILE=quick; shift ;;
        --standard) PROFILE=standard; shift ;;
        --full) PROFILE=full; shift ;;
        --full-with-extras) PROFILE=full-with-extras; shift ;;
        --only) ONLY="$2"; shift 2 ;;
        --skip) SKIP_LIST="$2"; shift 2 ;;
        --baseline) BASELINE="$2"; shift 2 ;;
        --out) OUT="$2"; shift 2 ;;
        -v|--verbose) VERBOSE=true; shift ;;
        --list)
            printf '%-14s %-16s %-13s %-6s %s\n' ID PROFILE AREA LIMIT TITLE
            for s in "${STEPS[@]}"; do IFS='|' read -r id prof area title limit <<<"$s"; printf '%-14s %-16s %-13s %-6s %s\n' "$id" "$prof" "$area" "${limit}s" "$title"; done
            exit 0 ;;
        -h|--help) usage; exit 0 ;;
        *) echo "Unknown option: $1 (see --help)" >&2; exit 2 ;;
    esac
done

# Keep the machine awake: on 2026-11-02 a laptop suspended mid-run, froze an
# e2e plot for 5 min and failed the step. Re-run under a logind inhibitor when
# one can be taken (desktop Linux); closing the lid still suspends
if [ -z "${PARANOIA_SLEEP_INHIBITED:-}" ] && command -v systemd-inhibit >/dev/null \
    && systemd-inhibit --what=idle:sleep --who=paranoia.sh --why=probe true >/dev/null 2>&1; then
    export PARANOIA_SLEEP_INHIBITED=1
    exec systemd-inhibit --what=idle:sleep --who=paranoia.sh --why="release checks running" \
        "$ROOT/paranoia.sh" ${ARGS[@]+"${ARGS[@]}"}
fi

# =============================================================================
# Environment shared by every step
# =============================================================================

# Node 22 from .nvmrc: the system Node can be too old for prettier / esbuild
if [ -s "$HOME/.nvm/nvm.sh" ]; then
    # shellcheck disable=SC1091
    source "$HOME/.nvm/nvm.sh" >/dev/null && nvm use >/dev/null 2>&1
fi
# Set in a VS Code terminal; the VS Code started by the tests would run as Node
unset ELECTRON_RUN_AS_NODE

PY="${PARANOIA_PYTHON:-$ROOT/.venv/bin/python}"
# eccodes variables of the shell, recorded by step env. The extension does not
# pass ECCODES_DEFINITION_PATH to its own environment (pythonScriptEnvironment,
# PythonManager.ts): the definitions of another eccodes version make every GRIB
# message unreadable. The harnesses do the same when the backend is that
# environment (or artefacts/backend-env, built like it)
SHELL_ECCODES="$(env | grep '^ECCODES_' | sort)"
as_own_environment() { unset ECCODES_DEFINITION_PATH; }
EXTENSION_ENV_PY="$HOME/.config/Code/User/globalStorage/eschalk0.scientific-data-viewer/python-environment/bin/python"
# Backend interpreter of the QA harnesses: what users get, the extension's own uv
# environment. Without one (CI, fresh machine) the env step builds the same in
# artefacts/backend-env; .venv (pinned, with kerchunk) is for the tooling
if [ -n "${SDV_PYTHON:-}" ]; then
    BACKEND_SOURCE="SDV_PYTHON"
elif [ -x "$EXTENSION_ENV_PY" ]; then
    SDV_PYTHON="$EXTENSION_ENV_PY"
    BACKEND_SOURCE="extension environment"
    as_own_environment
else
    SDV_PYTHON="$ROOT/.venv/bin/python"
    BACKEND_SOURCE="default"
fi
export SDV_PYTHON

VERSION="$(node -p "require('./package.json').version")"
MAJOR_MINOR="${VERSION%.*}"
if [ -z "$BASELINE" ]; then
    BASELINE="$(git tag --list 'v*' --sort=-v:refname | grep -vx "v$VERSION" | head -1)"
fi
ARTEFACTS="$ROOT/artefacts"
RELEASES="$ARTEFACTS/vsix-releases"
SAMPLES="$ARTEFACTS/sample-data"
PREVIOUS_VSIX="$RELEASES/scientific-data-viewer-${BASELINE#v}.vsix"

RUN_ID="$(date +%Y%m%d-%H%M%S)"
OUT="$(mkdir -p "${OUT:-$ARTEFACTS/paranoia/$RUN_ID}" && cd "${OUT:-$ARTEFACTS/paranoia/$RUN_ID}" && pwd)"
LOGS="$OUT/logs"
RESULTS="$OUT/results.tsv"
mkdir -p "$LOGS"
: >"$RESULTS"
[ "$OUT" = "$ARTEFACTS/paranoia/$RUN_ID" ] && ln -sfn "$RUN_ID" "$ARTEFACTS/paranoia/latest"

# QA harness outputs stay inside the run folder
export SDV_QA_OUT="$OUT/qa"
export SDV_QA_BASELINE="$OUT/baseline"
VSIX=""
EXT_DIR="$OUT/vsix/extension"
ARTIFACTS=()

# =============================================================================
# Step helpers: a step sets STATUS / SUMMARY; its output goes to its log
# =============================================================================

STATUS=PASS
SUMMARY=""
fail() { STATUS=FAIL; SUMMARY="$*"; }
warn() { [ "$STATUS" = FAIL ] || { STATUS=WARN; SUMMARY="$*"; }; }
skip() { STATUS=SKIP; SUMMARY="$*"; }
note() { [ "$STATUS" = PASS ] && SUMMARY="$*"; }

# Echo then run a command
run() { echo "\$ $*"; "$@"; }

# Run a command that opens windows: on $DISPLAY, else in xvfb-run; 125 if neither
with_display() {
    if [ -n "${DISPLAY:-}" ]; then
        run "$@"
    elif command -v xvfb-run >/dev/null; then
        run xvfb-run -a "$@"
    else
        echo "no display and no xvfb-run"
        return 125
    fi
}

# Run checks.py <command>: exit 0 / 1 / 3 and a last line SUMMARY: ...
checks() {
    local rc out
    out="$(mktemp)"
    run "$PY" scripts/paranoia/checks.py "$@" | tee "$out"
    rc=${PIPESTATUS[0]}
    local line
    line="$(sed -n 's/^SUMMARY: //p' "$out" | tail -1)"
    rm -f "$out"
    case $rc in
        0) note "$line" ;;
        3) warn "$line" ;;
        *) fail "${line:-checks.py $1 crashed (exit $rc)}" ;;
    esac
}

# Count lines of a log starting with a tag
count() { grep -c "^$1" "$2" 2>/dev/null || true; }

# =============================================================================
# Steps
# =============================================================================

# artefacts/backend-env: the environment the extension creates for its users
# (uv, Python 3.13, ALL_REQUIREMENTS + ENVIRONMENT_CONSTRAINTS, unpinned, no
# kerchunk), rebuilt when those requirements change or kerchunk got in
BACKEND_ENV="$ARTEFACTS/backend-env"
build_backend_env() {
    local dir="$BACKEND_ENV" requirements
    command -v uv >/dev/null || { echo "uv not found"; return 1; }
    requirements="$("$PY" scripts/paranoia/checks.py requirements)" || return 1
    if [ ! -x "$dir/bin/python" ] || [ "$(cat "$dir/requirements.txt" 2>/dev/null)" != "$requirements" ] \
        || "$dir/bin/python" -c 'import kerchunk' 2>/dev/null; then
        rm -rf "$dir"
        run uv venv --python 3.13 "$dir" || return 1
        # shellcheck disable=SC2086
        run uv pip install --python "$dir/bin/python" $requirements || return 1
        echo "$requirements" >"$dir/requirements.txt"
    fi
}

backend_env() {
    build_backend_env || return 1
    SDV_PYTHON="$BACKEND_ENV/bin/python"
    BACKEND_SOURCE="artefacts/backend-env, built like the extension's environment"
    export SDV_PYTHON
    as_own_environment
}

step_env() {
    local node_major
    node_major="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
    echo "node $(node -v 2>/dev/null), npm $(npm -v 2>/dev/null)"
    [ "$node_major" -ge 22 ] || { fail "Node 22+ required (found $(node -v 2>/dev/null || echo none)): nvm install 22"; return; }
    [ -x "$PY" ] || { fail "$PY missing: create the .venv (setup.sh) or set PARANOIA_PYTHON"; return; }
    "$PY" -c 'import sys; assert sys.version_info >= (3, 13), sys.version' || { fail "$PY is older than Python 3.13"; return; }
    echo "tooling python: $PY ($("$PY" --version))"
    if [ "$BACKEND_SOURCE" = default ] && command -v uv >/dev/null; then
        backend_env || { fail "cannot build artefacts/backend-env (the extension's environment)"; return; }
    fi
    echo "backend python: $SDV_PYTHON ($BACKEND_SOURCE)"
    echo "sleep: $([ -n "${PARANOIA_SLEEP_INHIBITED:-}" ] && echo 'blocked while the run lasts (systemd-inhibit)' || echo 'not blocked (no systemd-inhibit): keep the machine awake')"
    if [ -n "$SHELL_ECCODES" ]; then
        local dropped=""
        if grep -q '^ECCODES_DEFINITION_PATH=' <<<"$SHELL_ECCODES" && [ -z "${ECCODES_DEFINITION_PATH+set}" ]; then
            dropped=" (ECCODES_DEFINITION_PATH not passed to the backend, as the extension does for its own environment)"
        fi
        echo "eccodes variables of the shell$dropped:"
        sed 's/^/  /' <<<"$SHELL_ECCODES"
    else
        echo "eccodes variables of the shell: none"
    fi
    "$SDV_PYTHON" -c 'import xarray, zarr, matplotlib; print("xarray", xarray.__version__, "zarr", zarr.__version__, "matplotlib", matplotlib.__version__)' \
        || { fail "backend interpreter $SDV_PYTHON cannot import xarray / zarr / matplotlib"; return; }
    command -v pre-commit >/dev/null || "$PY" -m pre_commit --version >/dev/null 2>&1 || warn "pre-commit not found: pip install pre-commit"
    local t missing=()
    for t in uv unzip git; do command -v $t >/dev/null || missing+=("$t"); done
    [ -n "${DISPLAY:-}" ] || command -v xvfb-run >/dev/null || missing+=("display/xvfb-run")
    [ -n "$BASELINE" ] || missing+=("baseline tag")
    echo "baseline: ${BASELINE:-none}, previous package: $PREVIOUS_VSIX$([ -f "$PREVIOUS_VSIX" ] || echo ' (rebuilt from its tag when needed)')"
    [ ${#missing[@]} -eq 0 ] || warn "missing for some steps: ${missing[*]}"
    note "Node $(node -v), $("$PY" --version), backend: $("$SDV_PYTHON" -c 'import xarray; print("xarray", xarray.__version__)')"
}

step_git() {
    local branch dirty behind
    branch="$(git branch --show-current)"
    dirty="$(git status --porcelain)"
    run git status --short --branch
    behind="$(git rev-list --count HEAD..main 2>/dev/null || echo 0)"
    [ -z "$dirty" ] || warn "uncommitted changes: the results do not belong to a commit"
    [ "$behind" -eq 0 ] || warn "main has $behind commit(s) that $branch does not: rebase or merge before releasing"
    note "$branch at $(git rev-parse --short HEAD), $(git rev-list --count main..HEAD) commit(s) ahead of main, clean"
}

step_release() {
    local market openvsx
    market="$(timeout 60 npx --no-install vsce show eschalk0.scientific-data-viewer --json 2>/dev/null | "$PY" -c 'import json,sys; print(json.load(sys.stdin)["versions"][0]["version"])' 2>/dev/null)"
    openvsx="$(timeout 30 curl -fsS https://open-vsx.org/api/eschalk0/scientific-data-viewer 2>/dev/null | "$PY" -c 'import json,sys; print(json.load(sys.stdin)["version"])' 2>/dev/null)"
    checks release "$VERSION" --base main --published "Marketplace=$market" --published "Open VSX=$openvsx"
}

step_readme() {
    local generated
    generated="$(mktemp --suffix=.md)"
    run "$PY" scripts/generate_readme.py --no-timestamp --output "$generated" || { fail "generate_readme.py failed"; rm -f "$generated"; return; }
    if cmp -s "$generated" README.md; then
        note "README.md is up to date"
    else
        diff -u README.md "$generated" | head -80
        fail "README.md differs from package.json + docs/documentation.json: run scripts/generate_readme.py --no-timestamp"
    fi
    rm -f "$generated"
}

step_architecture() {
    if ! run "$PY" scripts/architecture/generate.py --check; then
        fail "docs/architecture/ is stale: fix scripts/architecture/, then generate.py"
        return
    fi
    # Regenerated (Graphviz) into the run folder: must give the committed files
    if ! command -v dot >/dev/null; then
        note "every module placed, every named symbol exists (Graphviz missing: not regenerated)"
        return
    fi
    run "$PY" scripts/architecture/generate.py --out "$OUT/architecture" || { fail "generate.py failed"; return; }
    if diff -rq "$OUT/architecture" docs/architecture; then
        note "every module placed, every named symbol exists; regenerated identically"
    elif dot -V 2>&1 | grep -q ' 2\.43\.'; then
        fail "regenerated diagrams differ from docs/architecture/ (same Graphviz 2.43): run generate.py and commit"
    else
        warn "regenerated diagrams differ, Graphviz $(dot -V 2>&1 | grep -o '[0-9][0-9.]*' | head -1) (committed with 2.43): layouts may differ between versions"
    fi
}

UV_ENV_CHANGED=false
step_docs() {
    checks docs
}

step_uv_env() {
    [ -n "$BASELINE" ] || { skip "no baseline tag"; return; }
    checks env-change "$BASELINE"
    [ "$STATUS" = WARN ] || return
    UV_ENV_CHANGED=true
    # The upgrade step answers the question: no warning when it runs
    if selected migration; then
        STATUS=PASS
        SUMMARY="changed since $BASELINE: users' uv environments are rebuilt at first start (checked by the migration step)"
    fi
}

step_pre_commit() {
    local before changed=() patch="$OUT/pre-commit.patch"
    local cmd=(pre-commit)
    command -v pre-commit >/dev/null || cmd=("$PY" -m pre_commit)
    before="$(git diff --name-only)"
    run "${cmd[@]}" run --all-files --color never
    local rc=$?
    # Files without changes before that the hooks rewrote: keep the fix as a
    # patch and restore them, so the run leaves the working tree as it was
    mapfile -t changed < <(comm -13 <(sort <<<"$before") <(git diff --name-only | sort) | grep .)
    if [ ${#changed[@]} -gt 0 ]; then
        git diff -- "${changed[@]}" >"$patch"
        git checkout -- "${changed[@]}"
        echo "restored ${changed[*]}; the hooks' fix is in $patch"
        ARTIFACTS+=("Fix of the pre-commit hooks (not applied): \`git apply $patch\`")
    fi
    if [ $rc -eq 0 ]; then
        note "every hook passed"
    elif [ ${#changed[@]} -gt 0 ]; then
        fail "hooks would reformat ${changed[*]} (the CI fails on it): git apply pre-commit.patch, commit"
    else
        fail "hook failures (lint, types, secrets...): see log"
    fi
}

step_compile() {
    # As vscode:prepublish: no stale compiled files of deleted sources
    run rm -rf out
    if run npm run --silent compile; then
        note "out/src and out/webview/webview.js built from scratch"
    else
        fail "npm run compile failed"
    fi
}

step_package() {
    local target="$OUT/scientific-data-viewer-$VERSION.vsix"
    if ! run npx --no-install vsce package --out "$target" </dev/null; then
        fail "vsce package failed"
        return
    fi
    VSIX="$target"
    rm -rf "$OUT/vsix"
    run unzip -q "$VSIX" -d "$OUT/vsix" || { fail "cannot unzip $VSIX"; return; }
    note "$(basename "$VSIX"), $(du -k "$VSIX" | cut -f1) KiB"
}

step_vsix() {
    [ -n "$VSIX" ] || { skip "no package (package step failed or not run)"; return; }
    local previous=()
    [ -f "$PREVIOUS_VSIX" ] && previous=(--previous "$PREVIOUS_VSIX")
    checks vsix "$VSIX" "${previous[@]}"
}

step_sample_data() {
    # Every run regenerates the files (seconds): the generators are tested too,
    # and the files match the code of this commit. The disposable files are
    # opened by the e2e suite S8 ("open 20 files quickly")
    if run "$PY" python/create_sample_data.py --overwrite --disposable; then
        note "artefacts/sample-data/ regenerated ($(find "$SAMPLES" -mindepth 1 -maxdepth 1 | wc -l) entries)"
    else
        fail "python/create_sample_data.py failed"
    fi
}

step_prototypes() {
    # Exploration scripts of scripts/prototypes/ (output in artefacts/prototypes/):
    # kept runnable while the feature they explore is being built
    local script failed=() n=0
    for script in scripts/prototypes/*.py; do
        [ -e "$script" ] || continue
        n=$((n + 1))
        run "$PY" "$script" || failed+=("$(basename "$script")")
    done
    if [ ${#failed[@]} -gt 0 ]; then
        fail "failed: ${failed[*]}"
    elif [ $n -eq 0 ]; then
        skip "no prototype script"
    else
        note "$n prototype script(s) ran, output in artefacts/prototypes/"
    fi
}

step_vsix_backend() {
    [ -d "$EXT_DIR" ] || { skip "no unpacked package (package step failed or not run)"; return; }
    checks smoke "$EXT_DIR" --python "$SDV_PYTHON" --samples "$SAMPLES"
}

step_pytest() {
    run "$PY" -m pytest python/tests -q -p no:cacheprovider
    local rc=$? last
    last="$(grep -E '(passed|failed|error)' "$LOGS/pytest.log" | tail -1 | tr -d '=' | xargs)"
    if [ $rc -eq 0 ]; then note "$last"; else fail "${last:-pytest exit $rc}"; fi
}

step_npm_test() {
    with_display npm test
    local rc=$? passing failing
    [ $rc -eq 125 ] && { skip "no display and no xvfb-run"; return; }
    passing="$(grep -Eo '[0-9]+ passing' "$LOGS/npm-test.log" | tail -1)"
    failing="$(grep -Eo '[0-9]+ failing' "$LOGS/npm-test.log" | tail -1)"
    if [ $rc -eq 0 ]; then note "${passing:-passed}"; else fail "${failing:-npm test exit $rc}${passing:+, $passing}"; fi
}

# Local snapshots (artefacts/golden, recorded on a known-good commit) when there
# are some; else (CI, fresh clone) recorded with the backend of the last
# release, in the baseline checkout of the qa-baseline step (the one the QA
# diffs use; --baseline chooses the release), and checked with the same
# interpreter. Cases whose options that release does not know are N/A
step_golden() {
    if [ -n "$(ls -A "$ARTEFACTS/golden" 2>/dev/null)" ]; then
        run "$PY" python/tools/golden_snapshots.py check
        local rc=$? last
        last="$(tail -1 "$LOGS/golden.log")"
        if [ $rc -eq 0 ]; then
            note "$last"
        else
            warn "$last: output changed since the snapshots were recorded; re-record if intended"
        fi
        return
    fi
    need_baseline || return
    local label
    label="$(git -C "$SDV_QA_BASELINE" rev-parse --short HEAD 2>/dev/null)"
    run "$PY" python/tools/golden_snapshots.py record --golden-dir "$OUT/golden" \
        --entry "$SDV_QA_BASELINE/python/get_data_info.py" >/dev/null || true
    run "$PY" python/tools/golden_snapshots.py check --golden-dir "$OUT/golden"
    local rc=$? last
    last="$(tail -1 "$LOGS/golden.log")"
    if [ $rc -eq 0 ]; then
        note "$last: same backend output as $BASELINE ($label)"
    else
        warn "$last: backend output differs from $BASELINE ($label); check that it is intended (diffs in the log)"
    fi
}

step_qa_fixtures() {
    if run "$PY" scripts/qa/fixtures/make_fixtures.py; then
        note "$(find "$SDV_QA_OUT/fixtures" -mindepth 1 -maxdepth 1 | wc -l) fixtures in qa/fixtures"
    else
        fail "make_fixtures.py failed"
    fi
}

BASELINE_CREATED=false
step_qa_baseline() {
    [ -n "$BASELINE" ] || { skip "no baseline tag (--baseline <ref>)"; return; }
    if run scripts/qa/backend/make_baseline.sh "$BASELINE"; then
        BASELINE_CREATED=true
        note "$BASELINE checked out in baseline/"
    else
        fail "cannot check out $BASELINE"
    fi
}

need_baseline() {
    [ -f "$SDV_QA_BASELINE/python/get_data_info.py" ] && return 0
    skip "no baseline checkout (qa-baseline step failed or not run)"
    return 1
}

step_qa_info() {
    need_baseline || return
    run "$PY" scripts/qa/backend/diff_info.py --out "$OUT/backend" || { fail "diff_info.py crashed"; return; }
    checks info-diff "$OUT/backend" "$LOGS/qa-info.log"
}

# Status of diff_plot.py / diff_scen.py from their exit code and tags
plot_tags() {
    local rc=$1 log=$2 what=$3 report=$4 same diff regress errchg fixed flaky
    same="$(count SAME "$log")"; diff="$(count DIFF "$log")"; regress="$(count 'REGRESSION?' "$log")"
    errchg="$(count ERR-CHANGED "$log")"; fixed="$(count 'FIXED?' "$log")"; flaky="$(count 'FLAKY?' "$log")"
    local counts="$same same, $diff differ, $fixed fixed, $regress regressed"
    [ "$flaky" -eq 0 ] || counts="$counts, $flaky flaky (not the same result when run again)"
    if [ "$regress" -gt 0 ] || [ "$rc" -ne 0 ]; then
        fail "$regress $what worked in $BASELINE and fail now ($counts)"
    elif [ "$diff" -gt 0 ] || [ "$errchg" -gt 0 ] || [ "$flaky" -gt 0 ]; then
        [ "$errchg" -eq 0 ] || counts="$counts, $errchg error message(s) changed"
        warn "$diff $what look different from $BASELINE: check that it is intended in ${report#"$OUT"/} ($counts)"
    else
        note "$counts"
    fi
}

step_qa_plot() {
    need_baseline || return
    [ -d "$OUT/backend/info" ] || { skip "needs the info of qa-info"; return; }
    run "$PY" scripts/qa/backend/diff_plot.py --out "$OUT/backend"
    plot_tags $? "$LOGS/qa-plot.log" "plots" "$OUT/backend/plots/plots.md"
    ARTIFACTS+=("Every variable plotted, old / new side by side: \`$OUT/backend/plots/plots.md\`")
}

step_qa_scen() {
    need_baseline || return
    run "$PY" scripts/qa/backend/diff_scen.py --out "$OUT/backend"
    plot_tags $? "$LOGS/qa-scen.log" "scenarios" "$OUT/backend/scenarios/scenarios.md"
    ARTIFACTS+=("Plot scenarios, old / new side by side: \`$OUT/backend/scenarios/scenarios.md\`")
}

step_qa_webview() {
    [ -f out/webview/webview.js ] || { skip "out/ not compiled"; return; }
    run node scripts/qa/webview/run-all.mjs
    local rc=$? passed failed
    passed="$(grep -c 'PASS' "$LOGS/qa-webview.log" || true)"
    failed="$(grep -c 'FAIL' "$LOGS/qa-webview.log" || true)"
    if [ $rc -eq 0 ]; then note "$passed checks passed (render, controls, cancel)"; else fail "$failed failing check(s): see log"; fi
    ARTIFACTS+=("Webview screenshots and exported pages: \`$SDV_QA_OUT/webview/\`")
}

step_npm_audit() {
    run npm audit --audit-level=moderate
    local rc=$?
    if [ $rc -eq 0 ]; then
        note "no moderate or worse vulnerability"
    else
        local summary
        summary="$(grep -E 'vulnerabilit' "$LOGS/npm-audit.log" | tail -1)"
        warn "${summary:-npm audit failed (offline?)}: dev dependencies only (no node_modules in the .vsix), but the CI fails on it: run npm audit fix, commit, then run paranoia again"
    fi
}

step_ci() {
    local sha
    sha="$(git rev-parse HEAD)"
    if [ "${GITHUB_ACTIONS:-}" = true ]; then
        # This run is a CI run: the other workflows of the commit run beside it
        note "running in GitHub Actions; other checks of this commit: ${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/commit/$sha"
        return
    fi
    if ! git branch -r --contains "$sha" 2>/dev/null | grep -q .; then
        warn "HEAD is not pushed: the CI (Linux and Windows) has not run on it"
        return
    fi
    if ! command -v gh >/dev/null || ! gh auth status >/dev/null 2>&1; then
        warn "cannot read the CI status (gh missing or not logged in): check the PR checks, Windows included"
        return
    fi
    run gh run list --commit "$sha" --json workflowName,status,conclusion,url \
        --template '{{range .}}{{.workflowName}}	{{.status}}	{{.conclusion}}	{{.url}}{{"\n"}}{{end}}' >"$OUT/ci.tsv"
    cat "$OUT/ci.tsv"
    if [ ! -s "$OUT/ci.tsv" ]; then
        warn "no CI run for $(git rev-parse --short HEAD)"
    elif grep -qvP '\tcompleted\tsuccess\t' "$OUT/ci.tsv"; then
        if grep -qP '\t(failure|cancelled|timed_out)\t' "$OUT/ci.tsv"; then fail "a CI run failed for this commit"; else warn "CI still running for this commit"; fi
    else
        note "every CI run of this commit succeeded (Linux and Windows)"
    fi
}

# Interpreter without the optional kerchunk, for the e2e suite S2 (clean error,
# then an interpreter switch): the backend interpreter when it has none, else
# artefacts/backend-env. The backend interpreter is never modified (kerchunk
# can be installed in the extension's environment from the error page)
no_kerchunk_python() {
    if [ -n "${SDV_NO_KERCHUNK_PYTHON:-}" ]; then
        :
    elif ! "$SDV_PYTHON" -c 'import kerchunk' 2>/dev/null; then
        SDV_NO_KERCHUNK_PYTHON="$SDV_PYTHON"
    else
        echo "$SDV_PYTHON has kerchunk: S2 uses artefacts/backend-env"
        build_backend_env || return 1
        SDV_NO_KERCHUNK_PYTHON="$BACKEND_ENV/bin/python"
    fi
    export SDV_NO_KERCHUNK_PYTHON
    echo "interpreter without kerchunk: $SDV_NO_KERCHUNK_PYTHON"
}

step_qa_e2e() {
    local root="$EXT_DIR" what="packaged extension"
    [ -d "$root" ] || { root="$ROOT"; what="working tree (no package)"; }
    no_kerchunk_python || { fail "cannot build artefacts/backend-env (interpreter without kerchunk for the e2e suite S2)"; return; }
    EXT_ROOT="$root" with_display node scripts/qa/e2e/runner.cjs paranoia
    local rc=$?
    [ $rc -eq 125 ] && { skip "no display and no xvfb-run"; return; }
    if [ $rc -eq 0 ]; then note "every suite passed on the $what"; else fail "e2e suites failed on the $what"; fi
    ARTIFACTS+=("End-to-end observations: \`$SDV_QA_OUT/e2e/runs/paranoia/results.json\` (most suites record rather than assert: read it when a behaviour changes)")
}

# Getting Started walkthrough: each way a new user can reach a first plot (uv,
# own interpreter with or without packages, no uv, Python extension installed
# before or during the session), each in a fresh VS Code profile
# (scripts/qa/e2e/walkthrough.cjs). Needs uv, network (packages, Python
# extension) and a display.
step_walkthrough() {
    local root="$EXT_DIR" what="packaged extension"
    [ -d "$root" ] || { root="$ROOT"; what="working tree (no package)"; }
    local out rc line
    out="$(mktemp)"
    EXT_ROOT="$root" with_display node scripts/qa/e2e/walkthrough.cjs | tee "$out"
    rc=${PIPESTATUS[0]}
    line="$(sed -n 's/^SUMMARY: //p' "$out" | tail -1)"
    rm -f "$out"
    case $rc in
        0) note "$line ($what)" ;;
        3) warn "$line ($what)" ;;
        125) skip "no display and no xvfb-run" ;;
        *) fail "${line:-walkthrough.cjs crashed (exit $rc)} ($what)" ;;
    esac
    ARTIFACTS+=("Getting Started walkthrough scenarios: \`$SDV_QA_OUT/e2e/walkthrough/REPORT.md\`")
}

# Stores behind a login, live (scripts/qa/remote/live_credentials.py), with the
# maintainer's ~/.config/sdv-dev/test-credentials.env. Without it the step is
# optional (EXTRA): a skip would keep every --full run from READY, on CI too
step_remote_live() {
    local out rc line
    out="$(mktemp)"
    run "$PY" scripts/qa/remote/live_credentials.py --out "$SDV_QA_OUT/remote-live" | tee "$out"
    rc=${PIPESTATUS[0]}
    line="$(sed -n 's/^SUMMARY: //p' "$out" | tail -1)"
    rm -f "$out"
    case $rc in
        0) note "$line" ;;
        3) warn "$line" ;;
        125) STATUS=EXTRA; SUMMARY="$line (optional)" ;;
        *) fail "${line:-live_credentials.py crashed (exit $rc)}" ;;
    esac
    [ $rc -eq 125 ] || ARTIFACTS+=("Stores behind a login: \`$SDV_QA_OUT/remote-live/REPORT.md\`")
}

# Releases to migrate from: the last patch of each minor release tagged from
# PARANOIA_MIGRATION_MIN (0.12.1) up to this version, excluded
# (PARANOIA_MIGRATION_FROM="0.12.1" to choose)
migration_sources() {
    if [ -n "${PARANOIA_MIGRATION_FROM:-}" ]; then
        tr ' ' '\n' <<<"$PARANOIA_MIGRATION_FROM"
        return
    fi
    local v min="${PARANOIA_MIGRATION_MIN:-0.12.1}"
    for v in $(git tag --list 'v*' | sed -n 's/^v\([0-9]*\.[0-9]*\.[0-9]*\)$/\1/p' | sort -V); do
        [ "$(printf '%s\n' "$min" "$v" | sort -V | head -1)" = "$min" ] || continue
        [ "$v" != "$VERSION" ] && [ "$(printf '%s\n' "$v" "$VERSION" | sort -V | head -1)" = "$v" ] && echo "$v"
    done | awk -F. '{ last[$1 "." $2] = $0; if (!seen[$1 "." $2]++) order[++n] = $1 "." $2 } END { for (i = 1; i <= n; i++) print last[order[i]] }'
}

# The .vsix of a release, rebuilt from its tag when missing (scripts/release-vsix.sh)
release_vsix() {
    local file="$RELEASES/scientific-data-viewer-$1.vsix"
    [ -f "$file" ] || run scripts/release-vsix.sh "$1" >&2 || return 1
    echo "$file"
}

# Limit of one sandbox run (scripts/upgrade-sandbox.sh): 93 to 136 s in the run
# of 2026-10-31; room for a cold uv cache and one failing wait (600 s)
SANDBOX_LIMIT_S=900

# One run of the migration test (scripts/upgrade-sandbox.sh) per case; the
# expectation (rebuild or keep) follows from each release, except for the two
# synthetic cases that pin the rule of ENVIRONMENT_REVISION down
step_migration() {
    [ -n "$VSIX" ] || { skip "no package (package step failed or not run)"; return; }
    local cases=() case name old expect extra outcome passed=() failed=() untested=()
    for v in $(migration_sources); do
        local old_vsix
        if ! old_vsix="$(release_vsix "$v")"; then
            failed+=("v$v (cannot rebuild its .vsix)")
            continue
        fi
        cases+=("v$v|$old_vsix||")
    done
    cases+=("same release|$VSIX|keep|" "next revision|$VSIX|rebuild|--bump-new")
    for case in "${cases[@]}"; do
        IFS='|' read -r name old expect extra <<<"$case"
        local dir="$OUT/migration/${name// /-}"
        echo "===== $name -> $VERSION ====="
        mkdir -p "$dir"
        # shellcheck disable=SC2086
        with_display timeout -k 60 "$SANDBOX_LIMIT_S" scripts/upgrade-sandbox.sh --old "$old" --new "$VSIX" ${expect:+--expect "$expect"} $extra --dir "$dir" 2>&1 |
            tee "$dir.log"
        local rc=${PIPESTATUS[0]}
        outcome="$(sed -n 's/.*== Result: .*(\(rebuild\|keep\)).*/\1/p' "$dir.log" | tail -1)"
        case $rc in
            0) passed+=("$name: ${outcome:-?}") ;;
            3) untested+=("$name") ;;
            124) failed+=("$name (timed out after ${SANDBOX_LIMIT_S}s)") ;;
            125) skip "no display and no xvfb-run"; return ;;
            *) failed+=("$name") ;;
        esac
    done
    echo
    printf 'passed: %s\n' "${passed[@]}"
    if [ ${#failed[@]} -gt 0 ]; then
        fail "migration to $VERSION fails from: ${failed[*]} (see migration/<case>.log)"
    elif [ ${#untested[@]} -gt 0 ]; then
        warn "${untested[*]} could not create their environment on this machine: not tested; ${#passed[@]} migration(s) passed"
    else
        note "${#passed[@]} migrations keep users working ($(IFS=';'; echo "${passed[*]}" | sed 's/;/, /g'))"
    fi
}

# What happens when the rebuild goes wrong. The rebuild code is the new
# release's: from the last release when it rebuilds, else from this release
# with its revision raised (as the next release that needs a rebuild)
step_upgrade() {
    [ -n "$VSIX" ] || { skip "no package (package step failed or not run)"; return; }
    local from=(--old "$VSIX" --bump-new) label="$VERSION with a raised revision"
    if $UV_ENV_CHANGED && [ -n "$BASELINE" ] && PREVIOUS_VSIX="$(release_vsix "${BASELINE#v}")"; then
        from=(--old "$PREVIOUS_VSIX")
        label="$BASELINE"
    fi
    local scenario failed=()
    for scenario in offline interrupted; do
        echo "===== scenario: $scenario ====="
        mkdir -p "$OUT/upgrade/$scenario"
        with_display timeout -k 60 "$SANDBOX_LIMIT_S" scripts/upgrade-sandbox.sh "${from[@]}" --new "$VSIX" --scenario "$scenario" --dir "$OUT/upgrade/$scenario"
        case $? in
            0) ;;
            124) failed+=("$scenario (timed out after ${SANDBOX_LIMIT_S}s)") ;;
            125) skip "no display and no xvfb-run"; return ;;
            *) failed+=("$scenario") ;;
        esac
    done
    if [ ${#failed[@]} -eq 0 ]; then
        note "from $label: a failed (offline) or interrupted rebuild keeps the previous environment, the next start rebuilds it"
    else
        fail "rebuild from $label fails when: ${failed[*]}"
    fi
}

step_screenshots() {
    if run npm run --silent screenshots -- --skip-compile; then
        local gallery="$ARTEFACTS/screenshots/v$MAJOR_MINOR/index.html"
        note "gallery: artefacts/screenshots/v$MAJOR_MINOR/index.html"
        ARTIFACTS+=("Viewer screenshots in every theme: \`$gallery\`")
    else
        fail "npm run screenshots failed"
    fi
}

# Demo video (scripts/demo-video/README.md): the packaged extension in a fresh
# VS Code, offscreen, played like a new user (Python set up with uv, the sample
# opened from the Explorer, plots), filmed, then edited into an MP4. Needs uv and
# network (uv environment, Pillow and ffmpeg for the montage); no display.
step_demo_video() {
    [ -n "$VSIX" ] || { skip "no package (package step failed or not run)"; return; }
    command -v uv >/dev/null || { skip "uv not installed"; return; }
    local out="$ARTEFACTS/demo-video"
    if ! run node scripts/demo-video/record.mjs --vsix "$VSIX" --out "$out"; then
        fail "recording failed: see artefacts/demo-video/recording/failure.png"
        return
    fi
    if run uv run --no-project --with pillow --with imageio-ffmpeg python scripts/demo-video/montage.py \
        --recording "$out/recording" --out "$out/scientific-data-viewer-demo.mp4"; then
        note "artefacts/demo-video/scientific-data-viewer-demo.mp4"
        ARTIFACTS+=("Demo video (first use, from Python set up to plots): \`$out/scientific-data-viewer-demo.mp4\`")
    else
        fail "montage.py failed"
    fi
}

# Cockpit view (scripts/demo-video/cockpit-tour.mjs) in a fresh VS Code: the
# check at its first show, a tile opening the sample, Copy Diagnostics pasted
# without a path, the status bar item focusing the view. Offline; no display.
step_cockpit() {
    [ -n "$VSIX" ] || { skip "no package (package step failed or not run)"; return; }
    if run node scripts/demo-video/record.mjs --vsix "$VSIX" --skip-setup \
        --scenario scripts/demo-video/cockpit-tour.mjs --out "$ARTEFACTS/cockpit-tour"; then
        note "screenshots in artefacts/cockpit-tour/shots/"
        ARTIFACTS+=("Cockpit view, real VS Code: \`$ARTEFACTS/cockpit-tour/shots/\`")
    else
        fail "cockpit tour failed: see artefacts/cockpit-tour/recording/failure.png"
    fi
}

# Slide decks (scripts/slides/): the remote tour takes the screenshots in a fresh
# VS Code (live catalogs and stores, about 4 min), the basemap check draws its
# pictures on remote products, then build.py writes the decks with them to
# artefacts/slides/. Needs the network; no display.
step_slides() {
    [ -n "$VSIX" ] || { skip "no package (package step failed or not run)"; return; }
    if ! run node scripts/demo-video/record.mjs --vsix "$VSIX" --skip-setup \
        --scenario scripts/demo-video/remote-tour.mjs --out "$ARTEFACTS/remote-tour"; then
        fail "remote tour failed: see artefacts/remote-tour/recording/failure.png"
        return
    fi
    run "$PY" scripts/prototypes/basemap_check.py --remote || { fail "basemap_check.py --remote failed"; return; }
    if run "$PY" scripts/slides/build.py --out "$ARTEFACTS/slides"; then
        note "artefacts/slides/<deck>/index.html"
        ARTIFACTS+=("Slide decks (remote Zarr, cockpit): \`$ARTEFACTS/slides/\`")
    else
        fail "build.py: a picture is missing"
    fi
}

# =============================================================================
# Runner
# =============================================================================

profile_rank() { case "$1" in quick) echo 1 ;; standard) echo 2 ;; full) echo 3 ;; full-with-extras) echo 4 ;; esac; }
in_list() { [[ ",$2," == *",$1,"* ]]; }
step_profile() {
    local s
    for s in "${STEPS[@]}"; do [ "${s%%|*}" = "$1" ] && { s="${s#*|}"; echo "${s%%|*}"; return; }; done
}
# Whether step <id> runs in this invocation
selected() {
    if [ -n "$ONLY" ]; then in_list "$1" "$ONLY"; return; fi
    ! in_list "$1" "$SKIP_LIST" && [ "$(profile_rank "$(step_profile "$1")")" -le "$(profile_rank "$PROFILE")" ]
}

# Process ids below <pid>, except the subtrees of the other arguments
descendants() {
    local pid=$1 child
    shift
    for child in $(pgrep -P "$pid"); do
        in_list "$child" "$(IFS=,; echo "$*")" && continue
        echo "$child"
        descendants "$child" "$@"
    done
}

# Run in the background during a step: after <limit> seconds, create <marker>
# and stop every process the step started (SIGTERM, SIGKILL 30 s later). The
# step goes on with their failure; the runner then fails it
watchdog() {
    local limit=$1 marker=$2 me=$BASHPID sleeper signal pids
    trap 'kill "$sleeper" 2>/dev/null; exit 0' TERM
    sleep "$limit" &
    sleeper=$!
    wait "$sleeper" || exit 0
    : >"$marker"
    echo "paranoia.sh: the step reached its limit of ${limit}s: stopping it"
    for signal in TERM KILL; do
        pids="$(descendants $$ "$me" ${tail_pid:-})"
        # shellcheck disable=SC2086
        [ -z "$pids" ] || kill -"$signal" $pids 2>/dev/null
        [ "$signal" = KILL ] && break
        sleep 30 &
        sleeper=$!
        wait "$sleeper" || exit 0
    done
}

INTERRUPTED=false
trap 'INTERRUPTED=true' INT
cleanup() {
    if $BASELINE_CREATED; then
        scripts/qa/backend/make_baseline.sh --remove >/dev/null 2>&1 || true
    fi
}
trap cleanup EXIT

echo -e "${BLUE}Paranoia: v$VERSION vs $BASELINE, profile ${ONLY:+--only }${ONLY:-$PROFILE}${NC}"
echo -e "${DIM}$OUT${NC}"
for s in "${STEPS[@]}"; do
    IFS='|' read -r id prof area title limit <<<"$s"
    STATUS=PASS
    SUMMARY=""
    start=$SECONDS
    if [ -n "$ONLY" ] && ! in_list "$id" "$ONLY"; then
        continue
    elif [ -z "$ONLY" ] && [ "$prof" = full-with-extras ] \
        && { [ "$PROFILE" != full-with-extras ] || in_list "$id" "$SKIP_LIST"; }; then
        # Not a check: listed as EXTRA, never lowers the verdict of a full run
        STATUS=EXTRA
        SUMMARY="extra, not a check: --full-with-extras (or --only $id)"
    elif in_list "$id" "$SKIP_LIST"; then
        skip "skipped with --skip"
    elif [ -z "$ONLY" ] && [ "$(profile_rank "$prof")" -gt "$(profile_rank "$PROFILE")" ]; then
        skip "not in the $PROFILE profile (--$prof)"
    elif $INTERRUPTED; then
        skip "run interrupted before this step"
    else
        printf "${BLUE}▶${NC} %-14s %s ... " "$id" "$title"
        # The log is written directly (steps read it back); --verbose follows it
        : >"$LOGS/$id.log"
        tail_pid=""
        if $VERBOSE; then
            echo
            tail -n +1 -f "$LOGS/$id.log" &
            tail_pid=$!
        fi
        timed_out="$OUT/.timed-out"
        rm -f "$timed_out"
        watchdog "$limit" "$timed_out" >>"$LOGS/$id.log" 2>&1 &
        watchdog_pid=$!
        "step_${id//-/_}" >>"$LOGS/$id.log" 2>&1
        kill "$watchdog_pid" 2>/dev/null
        wait "$watchdog_pid" 2>/dev/null
        if [ -e "$timed_out" ]; then
            rm -f "$timed_out"
            fail "timed out: stopped after ${limit}s, the limit of the step (STEPS in paranoia.sh); see the log"
        fi
        if $VERBOSE; then
            sleep 0.5
            kill "$tail_pid" 2>/dev/null
            wait "$tail_pid" 2>/dev/null
        fi
        if $INTERRUPTED && [ "$STATUS" != SKIP ]; then fail "interrupted (Ctrl+C)"; fi
        case $STATUS in
            PASS) color=$GREEN ;; FAIL) color=$RED ;; WARN) color=$YELLOW ;; *) color=$DIM ;;
        esac
        printf "${color}%s${NC} ${DIM}(%ss)${NC} %s\n" "$STATUS" "$((SECONDS - start))" "$SUMMARY"
    fi
    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$id" "$area" "$title" "$STATUS" "$((SECONDS - start))" "${SUMMARY//$'\t'/ }" >>"$RESULTS"
done

{
    echo "VERSION=$VERSION"
    echo "BASELINE=$BASELINE"
    echo "PROFILE=$([ -n "$ONLY" ] && echo custom || echo "$PROFILE")"
    echo "SELECTION=${ONLY:+only $ONLY}${SKIP_LIST:+ skip $SKIP_LIST}"
    echo "BRANCH=$(git branch --show-current)"
    echo "COMMIT=$(git rev-parse --short HEAD) $(git log -1 --format=%s)"
    echo "DIRTY=$([ -n "$(git status --porcelain)" ] && echo yes || echo no)"
    echo "STARTED=$(date -d "@$(( $(date +%s) - SECONDS ))" '+%Y-%m-%d %H:%M')"
    echo "MACHINE=$(uname -sr), DISPLAY=${DISPLAY:-none}"
    echo "NODE=$(node -v 2>/dev/null)"
    echo "PYTHON=$("$PY" --version 2>&1)"
    echo "BACKEND_PYTHON=$SDV_PYTHON"
    echo "BACKEND_VERSIONS=$("$SDV_PYTHON" -c 'import xarray, zarr; print(f"xarray {xarray.__version__}, zarr {zarr.__version__}")' 2>/dev/null)"
    echo "VSIX=${VSIX:-<not built>}"
    echo "ARTIFACTS=$(IFS=';'; echo "${ARTIFACTS[*]}")"
} >"$OUT/meta.env"

echo
"$PY" scripts/paranoia/checks.py report "$OUT"
echo -e "Report: ${BLUE}$OUT/REPORT.md${NC}"
grep -q $'\tFAIL\t' "$RESULTS" && exit 1
exit 0
