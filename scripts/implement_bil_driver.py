#!/usr/bin/env python3
"""Sequential, evidence-gated Grok driver for billing pack 01.

Only standard-library dependencies. The shell entry point supplies the same
interface as the CheckinPrep Stripe feature-pack driver. Application agents are
separate processes; Python owns ordering, test execution, acceptance and local
commits.
"""

from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
PACK = Path("documentation/10-feature-packs/01-billing")
DDD = PACK / "08-development-deliverable-documents"
SID = r"BIL-\d{2}"
DEFAULT_MODEL = "grok-4.7-high"
SCRIPT = "implement-bil-manual-eft-billing.sh"


class Blocked(RuntimeError):
    """Leave all work uncommitted and stop the sequence."""


@dataclass(frozen=True)
class Story:
    sid: str
    wave: int
    path: Path
    title: str
    dependencies: tuple[str, ...]
    criteria: frozenset[str]
    browser: bool
    evidence_gates: frozenset[str]


def git(root: Path, *args: str) -> str:
    return subprocess.check_output(["git", "-C", str(root), *args], text=True).strip()


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(path: Path, value: dict) -> None:
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, indent=2) + "\n")
    temporary.replace(path)


def read_json(path: Path) -> dict:
    try:
        value = json.loads(path.read_text())
    except (OSError, ValueError) as error:
        raise Blocked(f"Missing/invalid JSON evidence {path}: {error}") from error
    if not isinstance(value, dict):
        raise Blocked(f"Expected a JSON object: {path}")
    return value


def expand_ids(text: str, prefix: str, width: int) -> tuple[str, ...]:
    """Expand PREFIX-01, PREFIX-01–03 and PREFIX-01-PREFIX-03 into ordered IDs."""
    found: list[str] = []
    pattern = rf"{prefix}-(\d{{{width}}})(?:\s*[–-]\s*(?:{prefix}-)?(\d{{{width}}}))?"
    for start, end in re.findall(pattern, text):
        first, last = int(start), int(end or start)
        if last < first:
            raise Blocked(f"Inverted {prefix} range: {text}")
        for number in range(first, last + 1):
            sid = f"{prefix}-{number:0{width}d}"
            if sid not in found:
                found.append(sid)
    return tuple(found)


def parse_criteria(text: str) -> frozenset[str]:
    """Parse 'AC 1–7, 26, 36' including bare numbers after the first AC token."""
    match = re.search(r"AC\s+(.+?)(?:\s+and\s+BIL-E|$)", text)
    if not match:
        return frozenset()
    found: set[str] = set()
    for start, end in re.findall(r"(\d+)(?:\s*[–-]\s*(\d+))?", match.group(1)):
        first, last = int(start), int(end or start)
        if last < first:
            raise Blocked(f"Inverted acceptance range: {text}")
        found.update(f"AC {number}" for number in range(first, last + 1))
    return frozenset(found)


def parse_evidence_gates(text: str) -> frozenset[str]:
    found: set[str] = set()
    for start, end in re.findall(r"BIL-E(\d{2})(?:\s*[–-]\s*(?:BIL-)?E?(\d{2}))?", text):
        first, last = int(start), int(end or start)
        if last < first:
            raise Blocked(f"Inverted BIL-E range: {text}")
        found.update(f"BIL-E{number:02d}" for number in range(first, last + 1))
    return frozenset(found)


def story_wave(sid: str, dependencies: tuple[str, ...], waves: dict[str, int]) -> int:
    if not dependencies:
        return 1
    missing = [dep for dep in dependencies if dep not in waves]
    if missing:
        raise Blocked(f"Missing or out-of-order dependencies for {sid}: {missing}")
    return 1 + max(waves[dep] for dep in dependencies)


def discover(root: Path) -> list[Story]:
    """Read the DDD index table and verify exact DDD/dependency coverage."""
    readme = root / DDD / "README.md"
    text = readme.read_text()
    indexed = {}
    for path in (root / DDD / "EPIC-BIL-EFT").glob("BIL-*.md"):
        match = re.fullmatch(rf"({SID})\.md", path.name)
        if not match or match[1] in indexed:
            raise Blocked(f"Invalid/duplicate DDD: {path}")
        indexed[match[1]] = path
    browser_docs = "\n".join(
        p.read_text() for p in (root / PACK / "07-test-artifacts/03-playwright-designs").glob("*.md")
    )
    ux_docs = "\n".join(
        p.read_text() for p in (root / PACK / "06-ui-ux-design-documents").glob("*.md")
    )
    result, seen, waves = [], set(), {}
    for line in text.splitlines():
        match = re.match(rf"\| \[({SID})\]\(([^)]+)\) \| ([^|]+) \| ([^|]+) \|", line)
        if not match:
            continue
        sid, target, _scope, dep_cell = match.groups()
        path = (root / DDD / target).resolve()
        if sid in seen or sid not in indexed or path != indexed[sid].resolve():
            raise Blocked(f"Duplicate/missing/mismatched sequence DDD: {sid}")
        dependencies = () if dep_cell.strip().lower() == "none" else expand_ids(dep_cell, "BIL", 2)
        if any(dep == sid for dep in dependencies) or not set(dependencies) <= seen:
            raise Blocked(f"Missing or out-of-order dependencies for {sid}")
        content = path.read_text()
        evidence_row = next((row for row in content.splitlines()
                             if row.startswith("| Pending") or row.startswith("| Implemented")
                             or "Required evidence" in row or re.search(r"\| AC ", row)), "")
        # Prefer the DDD status table's Required evidence cell.
        table = re.search(r"\| Status \| Dependencies \| Required evidence \|\n\|[-| ]+\|\n\| [^|]+ \| [^|]+ \| ([^|]+) \|",
                          content)
        criteria_source = table.group(1) if table else evidence_row or content
        criteria = parse_criteria(criteria_source)
        if not criteria:
            raise Blocked(f"No acceptance criteria: {path}")
        title = content.splitlines()[0].removeprefix(f"# {sid} — ").removeprefix(f"# {sid}: ").strip()
        wave = story_wave(sid, dependencies, waves)
        browser = bool(browser_docs.strip()) or sid in ux_docs or "screen" in content.lower()
        result.append(Story(sid, wave, path, title, dependencies, criteria, browser,
                            parse_evidence_gates(criteria_source)))
        seen.add(sid)
        waves[sid] = wave
    if not result or seen != set(indexed):
        raise Blocked("Sequence table and DDD roster differ")
    return result


def dirty(root: Path) -> dict[str, str]:
    """NUL-delimited Git paths; preserve filenames with spaces/renames."""
    paths = set()
    for args in [("diff", "--name-only", "--no-renames", "-z", "HEAD"),
                 ("ls-files", "--others", "--exclude-standard", "-z")]:
        data = subprocess.check_output(["git", "-C", str(root), *args])
        paths.update(os.fsdecode(p) for p in data.split(b"\0") if p)
    return {name: digest(root / name) if (root / name).is_file() else "MISSING"
            for name in sorted(paths)}


def completed(root: Path, stories: list[Story]) -> set[str]:
    """An exit-zero agent or ordinary 'Implemented' subject is insufficient."""
    bodies = git(root, "log", "--format=%B%x00").split("\0")
    return {s.sid for s in stories if any(
        re.search(rf"^BIL-Verified: {s.sid}$", b, re.M)
        and re.search(rf"^BIL-DDD-SHA256: {digest(s.path)}$", b, re.M)
        and b.strip().startswith(f"Implemented {s.sid} — ") for b in bodies)}


def local_path(root: Path, value: str) -> Path:
    if not isinstance(value, str) or not value:
        raise Blocked("Verification paths must be nonempty strings")
    path = (root / value).resolve()
    if not path.is_relative_to(root.resolve()):
        raise Blocked(f"Verification path escapes repository: {value}")
    return path


def run_process(argv: list[str], *, cwd: Path, stdout, env=None,
                stderr=subprocess.STDOUT, watch=None, poll: float = 15.0) -> int:
    """Stop the entire agent/test process group when the driver is interrupted.

    watch(process) is called every poll seconds while the process runs."""
    with subprocess.Popen(argv, cwd=cwd, env=env, stdout=stdout,
                          stderr=stderr, start_new_session=True) as process:
        try:
            while True:
                try:
                    return process.wait(timeout=poll if watch else None)
                except subprocess.TimeoutExpired:
                    watch(process)
        except BaseException:
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGTERM)
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.wait()
            raise


# Grok can finish its work, write its report and then idle while waiting on
# background tasks. SIGINT makes a headless run flush a cancelled result; the
# driver treats that as success only when the phase reports already exist.
PHASE_REPORTS = {"implement": ("verification-plan.json",), "critique": ("critique.md",),
                 "polish": ("polish.md",), "review": ("review.md",),
                 "acceptance": ("acceptance.md", "acceptance.json")}


def _env_seconds(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


def _group_cpu_seconds(pgid: int) -> int:
    out = subprocess.run(["ps", "-o", "cputimes=", "-g", str(pgid)],
                         capture_output=True, text=True).stdout
    return sum(int(v) for v in out.split() if v.isdigit())


def latest_activity(root: Path, run: Path) -> float:
    """Newest mtime across the evidence directory and the uncommitted source slice."""
    newest = 0.0
    for base, _dirs, files in os.walk(run):
        for name in files:
            if name == "heartbeat.json":  # the watcher's own output is not agent activity
                continue
            try:
                newest = max(newest, os.stat(os.path.join(base, name)).st_mtime)
            except OSError:
                pass
    listing = subprocess.run(["git", "-C", str(root), "ls-files", "-m", "-o",
                              "--exclude-standard", "-z"], capture_output=True).stdout
    for name in listing.split(b"\0"):
        if name:
            try:
                newest = max(newest, (root / os.fsdecode(name)).stat().st_mtime)
            except OSError:
                pass
    return newest


def idle_watch(root: Path, run: Path, phase: str, notes: list[str]):
    """Interrupt a finished-but-idle agent; hard-stop one that never reports.

    AGENT_IDLE_SECONDS (default 300) of no file or CPU activity after the phase's
    reports exist; AGENT_HARD_TIMEOUT_SECONDS (default 7200, 0 disables) overall."""
    idle_after = _env_seconds("AGENT_IMPLEMENT_IDLE_SECONDS", 900) if phase == "implement" \
        else _env_seconds("AGENT_IDLE_SECONDS", 300)
    hard_after = _env_seconds("AGENT_HARD_TIMEOUT_SECONDS", 7200)
    started = time.time()
    state = {"cpu": None, "sent": False}

    def watch(process) -> None:
        now = time.time()
        if state["sent"]:
            return
        cpu = _group_cpu_seconds(process.pid)
        cpu_busy = state["cpu"] is not None and cpu - state["cpu"] >= 2
        state["cpu"] = cpu
        reports = [run / name for name in PHASE_REPORTS.get(phase, ())]
        ready = bool(reports) and all(r.is_file() and r.stat().st_mtime >= started for r in reports)
        quiet = now - max(latest_activity(root, run), started)
        if cpu_busy:
            state["busy_at"] = now
        quiet = min(quiet, now - state.get("busy_at", started))
        (run / "heartbeat.json").write_text(json.dumps(
            dict(phase=phase, pid=process.pid, elapsed_s=int(now - started), quiet_s=int(quiet),
                 reports_ready=ready, cpu_s=cpu, idle_limit_s=idle_after, updated=time.strftime("%H:%M:%S"))))
        if idle_after and ready and quiet >= idle_after:
            notes.append(f"{phase}: reports present and idle {int(quiet)}s; sent SIGINT")
            state["sent"] = True
            process.send_signal(signal.SIGINT)
        elif hard_after and now - started >= hard_after:
            notes.append(f"{phase}: no completion after {int(hard_after)}s; sent SIGINT")
            state["sent"] = True
            process.send_signal(signal.SIGINT)

    return watch


def report_counts(path: Path, kind: str) -> int:
    """Reject zero-test, skipped, expected-failure and flaky acceptance."""
    if kind == "junit":
        tree = ET.parse(path).getroot()
        tests = list(tree.iter("testcase"))
        if not tests or any(any(t.find(k) is not None for k in ("failure", "error", "skipped"))
                            for t in tests):
            raise Blocked(f"JUnit has zero/failed/skipped tests: {path}")
        if any(int(t.get(k, "0")) for t in tree.iter()
               if t.tag in {"testsuite", "testsuites"} for k in ("failures", "errors", "skipped")):
            raise Blocked(f"JUnit suite reports incomplete results: {path}")
        return len(tests)
    if kind == "playwright-json":
        data = read_json(path)
        stats = data.get("stats", {})
        if (not isinstance(stats.get("expected"), int) or stats["expected"] <= 0
                or any(stats.get(k, -1) != 0 for k in ("unexpected", "flaky", "skipped"))
                or data.get("errors")):
            raise Blocked(f"Playwright has zero/failed/flaky/skipped tests: {path}")

        def tests(suites):
            for suite in suites:
                for spec in suite.get("specs", []):
                    yield from spec.get("tests", [])
                yield from tests(suite.get("suites", []))

        actual = list(tests(data.get("suites", [])))
        if len(actual) != stats["expected"] or any(
            t.get("expectedStatus") != "passed" or t.get("status") != "expected"
            or len(t.get("results", [])) != 1 or t["results"][0].get("status") != "passed"
            for t in actual
        ):
            raise Blocked(f"Playwright test detail is incomplete/non-passing: {path}")
        return len(actual)
    if kind == "json":
        data = read_json(path)
        if not data:
            raise Blocked(f"Documentation review summary is empty: {path}")
        return 1
    raise Blocked(f"Unsupported test reporter: {kind}")


def ui_source(path: str) -> bool:
    suffix = Path(path).suffix
    return (path.startswith(("src/routes/", "src/lib/components/"))
            and suffix in {".svelte", ".css"}
            and ".test." not in path and ".spec." not in path)


def validate_plan(root: Path, story: Story, plan: dict) -> None:
    if plan.get("story") != story.sid:
        raise Blocked("Verification plan story identity mismatch")
    surfaces = plan.get("ui_surfaces")
    changed_ui = any(ui_source(p) for p in dirty(root))
    if not isinstance(surfaces, list) or ((story.browser or changed_ui) and not surfaces):
        raise Blocked("Allocated UI journey requires concrete built screens")
    for surface in surfaces:
        if not isinstance(surface, dict) or not isinstance(surface.get("url"), str):
            raise Blocked("UI targets require source/url objects")
        if (not local_path(root, surface["source"]).is_file()
                or urlparse(surface["url"]).hostname not in {"localhost", "127.0.0.1", "::1"}
                or urlparse(surface["url"]).scheme not in {"http", "https"}):
            raise Blocked("UI target must name existing source and isolated local URL")
    commands = plan.get("commands")
    if not isinstance(commands, list) or not commands:
        raise Blocked("No reproducible verification commands")
    required = {"unit", "integration"}
    if surfaces or story.browser:
        required |= {"playwright", "quality"}
    categories = set()
    report_paths = set()
    for check in commands:
        if not isinstance(check, dict):
            raise Blocked("Verification commands must be objects")
        category = check.get("category")
        if category not in {"unit", "integration", "playwright", "quality", "documentation"}:
            raise Blocked("Unknown verification category")
        categories.add(category)
        argv = check.get("argv")
        if not isinstance(argv, list) or not argv or any(not isinstance(a, str) or not a for a in argv):
            raise Blocked("Command must be a nonempty argv array, never a shell string")
        if not local_path(root, check["cwd"]).is_dir():
            raise Blocked("Verification cwd does not exist")
        reports = check.get("reports", [])
        if not isinstance(reports, list):
            raise Blocked("Command reports must be an array")
        if category in {"unit", "integration", "playwright"} and not reports:
            raise Blocked(f"Missing actual {category} test report")
        for report in reports:
            if not isinstance(report, dict) or not isinstance(report.get("format"), str):
                raise Blocked("Each test report requires path and format")
            path = local_path(root, report["path"])
            if path in report_paths:
                raise Blocked("Each test execution needs its own fresh report")
            report_paths.add(path)
            expected = ({"playwright-json"} if category == "playwright"
                        else {"json"} if category == "documentation" else {"junit"})
            if report["format"] not in expected:
                raise Blocked("Test reporter does not match verification layer")
    if not required <= categories:
        raise Blocked(f"Required verification categories missing: {sorted(required - categories)}")


def vitest_command(argv: list[str]) -> bool:
    if not argv:
        return False
    if argv[0] == "vitest" or "vitest" in argv[:3]:
        return True
    return argv[:3] in (["npm", "run", "test"], ["npm", "run", "test:unit"],
                        ["npm", "run", "test:integration"])


def normalize_plan(plan: dict, run: Path) -> bool:
    """Fill mechanical report gaps agents keep leaving; True when the plan changed.

    A vitest unit or integration command without a report gets the built-in
    JUnit reporter and a per-command output file inside the evidence directory.
    The report is still required to be fresh, non-empty and failure/skip free.
    """
    changed = False
    for number, check in enumerate(plan.get("commands", []), 1):
        argv = check.get("argv")
        if (check.get("category") not in {"unit", "integration"} or check.get("reports")
                or not isinstance(argv, list) or "--reporter=junit" in argv
                or not vitest_command(argv)):
            continue
        out = run / f"vitest-{number:02}.junit.xml"
        flags = ["--reporter=default", "--reporter=junit", f"--outputFile.junit={out}"]
        if argv[0] == "npm" and "--" not in argv:
            argv.insert(3, "--")
        at = argv.index("--") + 1 if "--" in argv else len(argv)
        argv[at:at] = flags
        check["reports"] = [{"path": str(out), "format": "junit"}]
        changed = True
    return changed


def verify(root: Path, story: Story, plan: dict, run: Path) -> None:
    if normalize_plan(plan, run):
        save(run / "verification-plan.json", plan)
    validate_plan(root, story, plan)
    results = []
    for number, check in enumerate(plan["commands"], 1):
        paths = [local_path(root, r["path"]) for r in check.get("reports", [])]
        for path in paths:
            if path.exists() and not path.is_file():
                raise Blocked(f"Missing/stale test report: {path}")
            if path.is_file():
                path.unlink()
        started = time.time_ns()
        logfile = run / f"verify-{number:02}-{check['category']}.log"
        print(f"  verify {check['category']}: {check['argv']}", flush=True)
        env = dict(os.environ, E2E_LIVE="1")
        with logfile.open("w") as log:
            exit_code = run_process(check["argv"], cwd=local_path(root, check["cwd"]),
                                    env=env, stdout=log)
        if exit_code:
            raise Blocked(f"Verification failed ({exit_code}): {logfile}")
        counts = []
        for path, report in zip(paths, check.get("reports", [])):
            if (not path.is_file() or path.stat().st_mtime_ns < started
                    or path.stat().st_size == 0):
                raise Blocked(f"Missing/stale test report: {path}")
            counts.append(report_counts(path, report["format"]))
        results.append(dict(category=check["category"], argv=check["argv"], cwd=check["cwd"],
                            exit_code=0, passed_counts=counts, log=str(logfile)))
    save(run / "verification-results.json", {"story": story.sid, "checks": results})


def prompt(root: Path, story: Story, phase: str, run: Path) -> str:
    """Each fresh agent receives paths, contracts, exact outputs and stop rules."""
    plan = run / "verification-plan.json"
    gates = ", ".join(sorted(story.evidence_gates)) or "none for this slice"
    phases = {
        "implement": f"""Implement every task in the DDD end to end: production domain/application/
persistence/integration/API/route code, migrations, worker jobs and mirrored
tests, polished scoped screens, unit tests, Testcontainers integration tests
and runnable live UI-only Playwright specs. Extend the existing listing-billing
module and provider/admin billing screens; do not invent a second billing
stack. Bring up or rebuild the local stack, fix concrete failures and inspect
app logs plus browser console/network. Deliver working behavior, not only
designs. Write {plan} using the exact schema below; include every relevant
targeted test command plus lint/check/boundaries/test/build commands under
quality. Update the DDD status from Pending implementation to Implemented and
append Implementation Notes: exact changed paths, command/cwd/expected result,
real counts, prerequisite setup, risks, deviations, next action. No task is
Done with blocked required acceptance. Production activation evidence
{gates} stays pending and dark; never claim a live bank credit, beneficiary
approval or BIL-E gate that has not actually been witnessed.
""",
        "critique": f"""Run /impeccable critique on EVERY built ui_surfaces entry in {plan}.
This automated critique-and-polish workflow is already requested. Follow the
installed skill and its critique reference, including both independent
assessments/detector and browser evidence. Do not merely mention the command
or describe the intended design. Load PRODUCT.md/DESIGN.md and existing design
tokens. Inspect actual desktop/tablet/mobile and relevant loading/empty/error/
pending/success states, keyboard/focus and money/status clarity. Record the
full critique with targets, severity, detector status, screenshots and browser
console findings in {run / 'critique.md'}; persist skill snapshots as required.
Critique is a review: leave source fixes to polish.
""",
        "polish": f"""Run /impeccable polish on EVERY built ui_surfaces entry in {plan}.
Read {run / 'critique.md'} and the skill's polish reference. Fix confirmed
functional and visual issues to a production quality bar: existing tokens,
layout/spacing/typography, clear financial states/copy, responsive reflow,
all interaction states, >=44px touch targets, contrast, keyboard/focus,
reduced motion, no layout shifts or unexpected first-party console errors.
Actually walk the flows after fixes; retain before/after screenshots and
targets in {run / 'polish.md'}. Add regression tests for behavior fixes,
update {plan} to rerun affected checks, and keep stage-7 policy/flows intact.
""",
        "review": f"""Adversarially review this story's complete uncommitted diff against its
DDD/LLD/ACs and tests. Starting HEAD: {git(root, 'rev-parse', 'HEAD')}.
Inspect git diff HEAD and untracked files, including earlier passes. Fix every
confirmed defect with regression tests. Review integer-cent money, anniversary
calendar arithmetic, permanent references and aliases, settlement idempotency,
account locks, statement certification, lapse holds, owner/admin authorization
and TOTP, outbox publication and redacted analytics. Reject stubbed/skipped/
zero-test coverage. Recheck polish after any UI fix. Ensure {plan} commands
exercise actual changed behavior and emit fresh required reports, not --list,
echo, snapshots or unrelated suites. Record findings/fixes/dismissals with
file:line in {run / 'review.md'}.
""",
        "acceptance": f"""Act as a competent stranger with no prior conversation. READ-ONLY source
review: only write {run / 'acceptance.json'} and {run / 'acceptance.md'}.
Apply the stranger test verbatim: 'could a competent stranger execute this step
with no additional context?' Execute/reproduce the documented setup and visible
flows where applicable; inspect this story's exact diff, final DDD status,
{plan}, {run / 'verification-results.json'}, raw test logs and fresh reports.
Independently confirm unit/integration/live Playwright test files really exist
and cover every AC; no missing/skipped layer is passed. Examine actual UI and
critique/polish evidence if ui_surfaces is nonempty; a clean detector is not
proof of polish. Confirm report counts, commands and screenshots, no invented
bank/beneficiary/legal proof, no TODO/stub completion. Check prerequisite
features in source as well as Git checkpoints. Do not fix source in this pass:
return blocked with concrete failing command/evidence/next step if anything
remains. Write acceptance.json exactly as:
{{"story":"{story.sid}","status":"verified","stranger_test":"passed",
"criteria_verified":{json.dumps(sorted(story.criteria))},"open_blockers":[],
"ui_critique":"passed or not_applicable","ui_polish":"passed or not_applicable"}}
Use literal "passed" for UI fields when built screens exist, otherwise
"not_applicable". Use status "blocked", stranger_test "failed" and concrete
open_blockers when incomplete. Write reproducible evidence in acceptance.md.
Never bless a missing real prerequisite or arbitrary N/A as verified.
BIL-E01–E05 production evidence remains a release gate, not a local pass.
""",
    }
    return f"""# Role and exact assignment
You are a fresh autonomous Peach Finder implementation agent. Workspace: {root}
Story: {story.sid} — {story.title}; dependency wave W{story.wave}.
Phase: {phase}. DDD: {story.path.relative_to(root)}
Predecessors: {', '.join(story.dependencies) or 'existing platform prerequisites only'}.
Per-story evidence directory: {run}
No outside chat context is required: read all authoritative inputs below.
If resumed-from.json exists here, read its referenced run state/error/reports
before retrying; retain that original evidence and review the entire dirty slice.

# Mandatory inputs before changes
Read CLAUDE.md and AGENTS.md; use Obsidian handoff and Memento per that protocol.
Read the whole DDD and every linked source; {PACK}/README.md;
{PACK}/00-business-requirements/billing-business-requirements.md;
{PACK}/01-functional-requirements-specification/; {PACK}/02-system-requirements-specification/;
{PACK}/03-user-stories/; {PACK}/04-solution-architecture/;
{PACK}/05-technical-design-documents/; {PACK}/06-ui-ux-design-documents/;
{PACK}/07-test-artifacts/; {DDD}/README.md;
{PACK}/09-deployment-operational-documents/.
Read documentation/04-solution-architecture/hld.md and
clean-code-guidelines-per-module.md, including listing-billing rules and §9/§13.
Inspect existing listing-billing implementation, tests and local runbooks
before editing. First verify predecessor artifacts and tests actually exist in
source, not just in commit subjects. A missing genuine predecessor blocks this
story before edits; do not stub it or silently implement a sibling DDD out of
order.

# Delivery and authority
{phases[phase]}
Build and verify this complete story autonomously; make routine implementation
choices from the documents. If a real required prerequisite is missing, record
Blocked and stop rather than fabricate it or weaken tests. Launch prices are
deployment inputs, not code constants: BILLING_DEFAULT_LISTING_PRICE_CENTS and
BILLING_DEFAULT_FEATURING_PRICE_CENTS seed platform config; billing reads prices
only through getConfig. Keep production issue dark until BIL-E01–E05 clear the
runbook gates. No real payment, production flag/account change, push, PR,
production restart/deployment or reset is authorized by this driver. Local
test-stack setup is permitted; no destructive reset of existing data.
Money is integer ZAR cents. Every billing state transition is idempotent and
audit-logged in-transaction. Compatible readers/schema precede new writers.
Featuring keeps its independent entitlement and schedule. Massage-session
payments remain outside Peach Finder.

# Tests, UI and stranger-test handoff
Deliver relevant unit tests (no DB), Testcontainers integration tests against
real PostgreSQL, and live seeded Playwright. Your delivery must pass the
stranger test: 'could a competent stranger execute this step with no additional
context?' Resolve routine gaps in the repository and record reproducible
instructions; do not rely on this agent's chat history.
Put Node 24 on PATH. Run targeted unit and integration commands plus lint,
check, boundaries and build. Record exact executable command/cwd/real test
counts. Playwright: E2E_LIVE=1, execution: live-stack-seeded, stub_mode:
forbidden, UI-only. Forbidden inside specs or reachable helpers: page.route/
route.fulfill, fixture JSON substituted for HTTP, E2E_LIVE=0, page.request/
fetch/direct service APIs, DB/MinIO setup/assertions or hidden clock/provider
mutation. Use navigate/click/type/upload and visible assertions, not force:true.
No required skipped/zero-test run can complete a story. Absent infrastructure
is Blocked, healthy wrong behavior is Failed. For any built screen actually
apply /impeccable; critique and polish are separate mandatory agent passes,
followed by review, command reruns and stranger acceptance. Retain redacted
screenshots, URLs, console/network errors and reproducible setup. Never log
tokens, full bank narratives, account numbers or personal payment data.
Output must let a stranger reproduce the step: inputs and source paths,
prerequisites/setup, exact commands/cwd, expected and actual results, evidence
locations, cleanup, unresolved gates and next action. Update DDD status and
Implementation Notes truthfully.

# Verification plan contract
{plan} is a JSON object. Example (replace sample paths/argv with actual tests):
{{"story":"{story.sid}","ui_surfaces":[{{"source":"src/routes/provider/billing/+page.svelte",
"url":"http://localhost:5173/provider/billing"}}],"commands":[
{{"category":"unit","cwd":".","argv":["npm","run","test:unit","--","src/lib/server/modules/listing-billing/actual.test.ts"],
"reports":[{{"path":"logs/implementation-bil/{story.sid}/unit.junit.xml","format":"junit"}}]}},
{{"category":"integration","cwd":".","argv":["npm","run","test:integration","--","src/lib/server/modules/listing-billing/actual.integration.test.ts"],
"reports":[{{"path":"logs/implementation-bil/{story.sid}/integration.junit.xml","format":"junit"}}]}},
{{"category":"playwright","cwd":"testing/playwright",
"argv":["npx","playwright","test","manual-eft.e2e.ts","--grep","{story.sid}","--reporter=json"],
"reports":[{{"path":"testing/playwright/test-results/{story.sid}.json","format":"playwright-json"}}]}},
{{"category":"quality","cwd":".","argv":["npm","run","check"],"reports":[]}}]}}
A vitest command (npm run test / test:unit / test:integration) gets a JUnit
reporter and report added by the driver if you leave "reports" empty. Edit the
plan in place: never delete or truncate existing entries or their braces/
"category" keys. Reports are explicit repository-relative files (no globs),
created by the actual runner: configure PLAYWRIGHT_JSON_OUTPUT_NAME in the
command environment via an argv such as ["env","PLAYWRIGHT_JSON_OUTPUT_NAME=<absolute-output>","npx",...]
or existing runner config. cwd is repository-relative; argv is an array with
no shell expansion. Each unit/IT command needs distinct fresh JUnit reports;
Playwright needs its actual JSON reporter with positive passing count, no
skips/flakes/expected failures. List every relevant report, not a token test.
Use separate commands for every lint/check/boundaries/test/build step; quality
commands need real zero exits. The driver reruns these AFTER review/polish.
Runtime stories require unit and integration; allocated/built UI additionally
requires Playwright and quality.

# Driver gates (enforced automatically; satisfy them before you finish)
- The DDD status cell must no longer read Pending implementation, and the DDD
  must contain a nonempty Implementation Notes section citing real evidence.
  If evidence does not exist yet (Playwright spec never written, an AC has no
  test), that is unfinished work: do it now. Name tests with the AC id
  (AC 1, AC 8, …) so each acceptance criterion is traceable. Production
  BIL-E01–E05 evidence stays explicitly blocked and dark.
- review.md walks documentation/04-solution-architecture/clean-code-guidelines-per-module.md
  §13 item by item (pass/fail with file:line); fix or record a reasoned
  exception for each failure, with a regression test for any correctness finding.
- Write your phase report LAST, then exit promptly: an agent that has written
  its reports and gone quiet is interrupted with SIGINT after AGENT_IDLE_SECONDS.
- Never commit or move HEAD; the driver owns the story commit.

# Git, scope and output
Do not commit, amend, reset, stash, push, stage, change branches or disable hooks.
The driver started from a clean tree and owns the eventual verified local commit.
Preserve unrelated work. Keep this driver's source unchanged. Work/evidence from
earlier phases of this SAME story is in {run}; review the entire git diff HEAD
and untracked slice, not only the last agent's changes. Exit nonzero for an
unrecoverable phase error, and name the precise failure/evidence/next action.
Never use agent exit zero, test discovery, a DDD checkbox or a screenshot as
standalone proof of completion. No co-author trailers in any git message.
"""


def parse_agent_output(text: str) -> dict:
    text = text.strip()
    try:
        value = json.loads(text)
        if isinstance(value, dict):
            return value
    except ValueError:
        pass
    decoder = json.JSONDecoder()
    last = None
    index = 0
    while True:
        brace = text.find("{", index)
        if brace < 0:
            break
        try:
            value, end = decoder.raw_decode(text, brace)
            if isinstance(value, dict):
                last = value
            index = end
        except ValueError:
            index = brace + 1
    if last is None:
        raise Blocked("Agent did not return the requested JSON output")
    return last


def run_agent(root: Path, story: Story, phase: str, run: Path, args) -> None:
    prompt_file = run / f"{phase}.prompt.txt"
    prompt_file.write_text(prompt(root, story, phase, run))
    print(f"  agent {phase}; model={args.model}; log={run / (phase + '.log')}", flush=True)
    notes: list[str] = []
    began = time.time()
    with (run / f"{phase}.log").open("w") as logfile, (run / f"{phase}.stderr.log").open("w") as errors:
        exit_code = run_process([args.agent, "--model", args.model, "--cwd", str(root),
                                 "--prompt-file", str(prompt_file), "--output-format", "json",
                                 "--always-approve"], cwd=root, stdout=logfile, stderr=errors,
                                watch=idle_watch(root, run, phase, notes),
                                poll=_env_seconds("AGENT_POLL_SECONDS", 15))
    record_timing(run, phase, time.time() - began)
    if notes:
        print(f"  {notes[0]}", flush=True)
        with (run / "idle-interrupts.txt").open("a") as record:
            record.write(notes[0] + "\n")
    interrupted_by_guard = bool(notes) and exit_code in (130, -signal.SIGINT)
    reports = [run / name for name in PHASE_REPORTS.get(phase, ())]
    reports_ready = bool(reports) and all(r.is_file() for r in reports)
    if interrupted_by_guard and reports_ready:
        print(f"  {phase}: guard interrupt after reports; continuing", flush=True)
        return
    if exit_code and not interrupted_by_guard:
        raise Blocked(f"{phase} agent exited {exit_code}; inspect {run / (phase + '.log')}")
    try:
        output = parse_agent_output((run / f"{phase}.log").read_text())
    except Blocked:
        if interrupted_by_guard and reports_ready:
            print(f"  {phase}: no result flushed after the guard's SIGINT; reports present, continuing",
                  flush=True)
            return
        raise Blocked(f"{phase} did not return the requested JSON output") from None
    cancelled = (output.get("stop_reason") == "cancelled"
                 or output.get("errors") == ["cancelled"])
    if interrupted_by_guard and cancelled and reports_ready:
        return
    if (output.get("is_error") or output.get("error") or output.get("type") == "error"
            or str(output.get("subtype", "")).startswith("error")):
        raise Blocked(f"{phase} returned an agent error")


def check_head(root: Path, head: str, branch: str) -> None:
    if git(root, "rev-parse", "HEAD") != head or git(root, "branch", "--show-current") != branch:
        raise Blocked("Agent changed HEAD/branch; inspect Git before continuing")
    if git(root, "diff", "--cached", "--name-only"):
        raise Blocked("Agent staged files; inspect index before continuing")


def ddd_issues(story: Story) -> list[str]:
    """Each remaining Pending implementation status or missing notes section."""
    text = story.path.read_text()
    issues = []
    for index, line in enumerate(text.splitlines(), 1):
        if re.search(r"\|\s*Pending implementation\s*\|", line):
            issues.append(f"status line {index}: {line.strip()[:110]}")
    notes = re.search(r"^## Implementation Notes\s*\n+(.*?)(?=^## |\Z)", text, re.M | re.S)
    if not notes or not notes.group(1).strip():
        issues.append("missing nonempty Implementation Notes section")
    return issues


def ddd_incomplete(story: Story) -> bool:
    return bool(ddd_issues(story))


def acceptance(root: Path, story: Story, plan: dict, run: Path) -> None:
    verdict = read_json(run / "acceptance.json")
    criteria = verdict.get("criteria_verified")
    if not isinstance(criteria, list) or any(not isinstance(c, str) for c in criteria):
        raise Blocked("Acceptance must list the verified original criterion IDs")
    if (verdict.get("story") != story.sid or verdict.get("status") != "verified"
            or verdict.get("stranger_test") != "passed" or verdict.get("open_blockers") != []
            or set(criteria) != story.criteria):
        raise Blocked(f"Stranger acceptance incomplete/blocked: {run / 'acceptance.json'}")
    expected = "passed" if plan["ui_surfaces"] else "not_applicable"
    if any(verdict.get(k) != expected for k in ("ui_critique", "ui_polish")):
        raise Blocked("UI critique/polish acceptance missing")
    for name in ["review.md", "acceptance.md"] + (["critique.md", "polish.md"] if plan["ui_surfaces"] else []):
        if not (run / name).is_file() or not (run / name).read_text().strip():
            raise Blocked(f"Missing independent report: {run / name}")
    if ddd_incomplete(story):
        raise Blocked("DDD task/done definition remains incomplete")


PHASES = ("implement", "critique", "polish", "review", "verify", "acceptance")


def carry_forward(archived: Path, run: Path, from_phase: str) -> None:
    """Copy evidence of the phases a resume skips; gates that rerun start fresh."""
    rerun = PHASES[PHASES.index(from_phase):]
    always_fresh = ("state.json", "resumed-from.json", "verify-", "verification-results",
                    "acceptance", *rerun)
    for item in archived.iterdir():
        if item.name == "verification-plan.json" or not item.name.startswith(always_fresh):
            if item.is_dir():
                shutil.copytree(item, run / item.name)
            else:
                shutil.copy2(item, run / item.name)


def require_saved_evidence(archived: Path, from_phase: str) -> None:
    plan_path = archived / "verification-plan.json"
    if not plan_path.is_file():
        raise Blocked(f"--from-phase {from_phase}: {plan_path} is missing")
    skipped = PHASES[:PHASES.index(from_phase)]
    ui = bool(read_json(plan_path).get("ui_surfaces"))
    needed = [f"{ph}.md" for ph in ("critique", "polish", "review")
              if ph in skipped and (ph == "review" or ui)]
    missing = [name for name in needed if not (archived / name).is_file()]
    if missing:
        raise Blocked(f"--from-phase {from_phase}: saved evidence in {archived} lacks {missing}")


def record_timing(run: Path, name: str, seconds: float) -> None:
    path = run / "timings.json"
    try:
        timings = json.loads(path.read_text())
    except (OSError, ValueError):
        timings = {}
    timings[name] = round(timings.get(name, 0) + seconds, 1)
    path.write_text(json.dumps(timings, indent=2) + "\n")


def preflight_before_verify(story: Story, plan: dict) -> None:
    """Fail in seconds, with the fix named, instead of after a long verify/acceptance."""
    issues = ddd_issues(story)
    if issues:
        raise Blocked(
            f"Before verification: {story.path} still has an open DDD status or missing notes:\n  "
            + "\n  ".join(issues) + "\n"
            "Mark the slice Implemented only where real evidence exists and cite it. "
            "BIL-E01–E05 remain explicitly blocked and dark. Missing evidence is real work: "
            "resume with --from-phase implement. Otherwise fix the text, then resume with "
            "--rebaseline --from-phase verify.")
    needs_docker = any(c.get("category") in {"integration", "playwright"} for c in plan["commands"])
    if needs_docker and not os.environ.get("BIL_SKIP_INFRA_CHECK"):
        probe = subprocess.run(["docker", "info"], capture_output=True)
        if probe.returncode:
            raise Blocked("Before verification: Docker is unavailable, so Testcontainers/live "
                          "Playwright cannot run; start Docker, then resume with --from-phase verify.")


def execute(root: Path, story: Story, run: Path, args, head: str, branch: str) -> str:
    start = PHASES.index(getattr(args, "from_phase", None) or "implement")
    for phase in ("implement", "critique", "polish", "review"):
        if PHASES.index(phase) < start:
            continue
        if phase in {"critique", "polish"}:
            plan = read_json(run / "verification-plan.json")
            if normalize_plan(plan, run):
                save(run / "verification-plan.json", plan)
            validate_plan(root, story, plan)
            if not plan["ui_surfaces"]:
                continue
        args.current_phase = phase
        run_agent(root, story, phase, run, args)
        check_head(root, head, branch)
    args.current_phase = "verify"
    plan = read_json(run / "verification-plan.json")
    preflight_before_verify(story, plan)
    began = time.time()
    verify(root, story, plan, run)
    record_timing(run, "verify", time.time() - began)
    check_head(root, head, branch)
    before = dirty(root)
    args.current_phase = "acceptance"
    run_agent(root, story, "acceptance", run, args)
    check_head(root, head, branch)
    if dirty(root) != before:
        raise Blocked("Acceptance modified source after final test execution")
    acceptance(root, story, plan, run)
    subprocess.run(["git", "-C", str(root), "diff", "--check"], check=True)
    paths = list(dirty(root))
    if not paths:
        raise Blocked("No delivered changes; refusing an empty completion checkpoint")
    tooling = [p for p in paths if p.startswith("scripts/") and "bil" in Path(p).name]
    if tooling:
        raise Blocked(f"Driver tooling changed during the story run: {tooling}; commit it "
                      "separately, then resume with --from-phase acceptance")
    subprocess.run(["git", "-C", str(root), "--literal-pathspecs", "add", "-A",
                    "--pathspec-from-file=-", "--pathspec-file-nul"],
                   input=b"\0".join(os.fsencode(p) for p in paths) + b"\0", check=True)
    message = (f"Implemented {story.sid} — {story.title}\n\n"
               f"BIL-Verified: {story.sid}\nBIL-DDD-SHA256: {digest(story.path)}\n")
    subprocess.run(["git", "-C", str(root), "commit", "-m", message], check=True)
    return git(root, "rev-parse", "HEAD")


def main(argv=None, root: Path = ROOT) -> int:
    parser = argparse.ArgumentParser(description=__doc__, epilog="""
Real runs require a clean worktree/index and commit each fully verified story
locally. No push/deploy/production activation. Dry-run/list launch no agents and
write no logs. Set MODEL (default grok-4.7-high), AGENT_BIN (grok), LOG_DIR
(logs/implementation-bil). Agent phases: implement -> /impeccable critique ->
/impeccable polish -> adversarial review/fix -> driver-run tests -> stranger
acceptance -> mandatory local commit. UI phases are N/A only for no built or
allocated screen. STOP_REQUESTED in LOG_DIR stops before the next story.
An interrupted/blocked story stays uncommitted; --resume-run DIR requires its
saved exact HEAD/branch/dirty fingerprint and restarts all gates for that story.
Add --from-phase {implement,critique,polish,review,verify,acceptance} to skip the
earlier agent phases: their saved reports/evidence are copied forward (critique/polish/
review reports must exist); verification and acceptance evidence never are, so verify
and acceptance always rerun.
--force reruns a completed story; it never bypasses dependencies or evidence.
Required skips, external evidence gaps, missing tests and zero/flaky results
block completion. Use --dry-run to inspect the selected order first.
""")
    parser.add_argument("--only")
    parser.add_argument("--start-from")
    parser.add_argument("--wave", type=lambda s: int(s.removeprefix("W")))
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--list", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--resume-run", type=Path)
    parser.add_argument("--from-phase", choices=PHASES,
                        help="with --resume-run: skip earlier agent phases and reuse their "
                             "saved evidence; verify and acceptance always rerun")
    parser.add_argument("--rebaseline", action="store_true",
                        help="with --resume-run: accept source edits made since the saved "
                             "state (e.g. a DDD/plan fix, or a killed run), listing them; "
                             "story, HEAD and branch must still match")
    parser.add_argument("--model", default=os.environ.get("MODEL", DEFAULT_MODEL))
    args = parser.parse_args(argv)
    args.agent = os.environ.get("AGENT_BIN", "grok")
    try:
        stories = discover(root)
        ids = [s.sid for s in stories]
        for value in (args.only, args.start_from):
            if value and value not in ids:
                raise Blocked(f"Unknown story: {value}")
        if args.wave is not None and args.wave not in {s.wave for s in stories}:
            raise Blocked(f"Unknown wave: {args.wave}")
        if args.from_phase and not args.resume_run:
            raise Blocked("--from-phase requires --resume-run")
        if args.rebaseline and not args.resume_run:
            raise Blocked("--rebaseline requires --resume-run")
        start = ids.index(args.start_from) if args.start_from else 0
        selected = [s for s in stories[start:] if (not args.only or s.sid == args.only)
                    and (args.wave is None or s.wave == args.wave)]
        if not selected:
            raise Blocked("Selection is empty")
        done = completed(root, stories)
        print(f"EPIC-BIL-EFT: {len(stories)} stories; model={args.model}", flush=True)
        if args.dry_run or args.list:
            for s in selected:
                verb = "SKIP" if s.sid in done and not args.force else "RUN"
                print(f"[{verb}] W{s.wave} {s.sid} — {s.title}")
            return 0
        if not shutil.which(args.agent):
            raise Blocked(f"Missing executable: {args.agent}")
        logdir = Path(os.environ.get("LOG_DIR", root / "logs/implementation-bil")).resolve()
        if logdir.is_relative_to(root):
            ignored = subprocess.run(["git", "-C", str(root), "check-ignore", "-q",
                                      str(logdir / "probe")]).returncode == 0
            if not ignored:
                raise Blocked("LOG_DIR inside repository must be gitignored")
        logdir.mkdir(parents=True, exist_ok=True)
        lockpath = root / git(root, "rev-parse", "--git-path", "bil-implementation.lock")
        with lockpath.open("w") as lock:
            try:
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                raise Blocked("Another billing driver holds the repository lock") from None
            resume = None
            if args.resume_run:
                if not args.only or len(selected) != 1:
                    raise Blocked("--resume-run requires --only STORY")
                run = args.resume_run.resolve()
                resume = read_json(run / "state.json")
                statuses = {"blocked", "interrupted"} | (
                    {"running", "complete"} if args.rebaseline else set())
                if (resume.get("story") != args.only or resume.get("root") != str(root)
                        or resume.get("head") != git(root, "rev-parse", "HEAD")
                        or resume.get("branch") != git(root, "branch", "--show-current")
                        or resume.get("status") not in statuses):
                    raise Blocked("Resume baseline differs; inspect saved state and working tree")
                now_dirty, saved = dirty(root), resume.get("dirty") or {}
                if saved != now_dirty:
                    changed = sorted(p for p in set(saved) | set(now_dirty)
                                     if saved.get(p) != now_dirty.get(p))
                    if not args.rebaseline:
                        raise Blocked(
                            "Resume baseline differs; inspect saved state and working tree "
                            f"({len(changed)} path(s) changed since it was saved, e.g. "
                            f"{changed[:3]}); if those edits are intended, add --rebaseline")
                    print(f"  rebaselining: {len(changed)} path(s) changed since the saved "
                          f"state: {changed[:8]}", flush=True)
                check_head(root, resume["head"], resume["branch"])
            elif dirty(root) or git(root, "diff", "--cached", "--name-only"):
                raise Blocked("Commit/preserve existing work before starting; dirty tree left untouched")
            for story in selected:
                if (logdir / "STOP_REQUESTED").exists():
                    raise Blocked("STOP_REQUESTED: no next DDD launched")
                if story.sid in done and not args.force:
                    print(f"[SKIP] {story.sid}: verified checkpoint", flush=True)
                    continue
                missing = set(story.dependencies) - done
                if missing:
                    raise Blocked(f"{story.sid}: missing verified predecessors {sorted(missing)}")
                if not resume:
                    if dirty(root):
                        raise Blocked("Working tree changed between stories; preserving it")
                    run = logdir / f"{story.sid}-{time.time_ns()}"
                    run.mkdir()
                else:
                    archived = run
                    run = logdir / f"{story.sid}-{time.time_ns()}-resume"
                    run.mkdir()
                    save(run / "resumed-from.json", {"run": str(archived),
                                                     "from_phase": args.from_phase or "implement"})
                    if args.from_phase:
                        require_saved_evidence(archived, args.from_phase)
                        carry_forward(archived, run, args.from_phase)
                head, branch = git(root, "rev-parse", "HEAD"), git(root, "branch", "--show-current")
                state = dict(story=story.sid, root=str(root), head=head, branch=branch, status="running")
                save(run / "state.json", state)
                print(f"[RUN] W{story.wave} {story.sid}; evidence={run}", flush=True)
                try:
                    commit = execute(root, story, run, args, head, branch)
                except (Exception, KeyboardInterrupt) as error:
                    failed = getattr(args, "current_phase", None)
                    state.update(status="interrupted" if isinstance(error, KeyboardInterrupt) else "blocked",
                                 dirty=dirty(root), error=str(error), phase=failed)
                    save(run / "state.json", state)
                    if failed:
                        print(f"[RESUME] ./scripts/{SCRIPT} "
                              f"--only {story.sid} --resume-run {run} --from-phase {failed}"
                              " (add --rebaseline after intentionally editing the tree/DDD/plan)",
                              file=sys.stderr, flush=True)
                    raise
                state.update(status="verified", commit=commit)
                save(run / "state.json", state)
                done.add(story.sid)
                resume = None
                print(f"[VERIFIED] {story.sid} {commit}", flush=True)
        return 0
    except (Blocked, OSError, ValueError, KeyError, IndexError, subprocess.CalledProcessError, ET.ParseError) as error:
        print(f"[BLOCKED] {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("[STOPPED] Interrupted; no completion claimed", file=sys.stderr)
        return 130


if __name__ == "__main__":
    def terminate(_signum, _frame):
        raise KeyboardInterrupt

    signal.signal(signal.SIGTERM, terminate)
    raise SystemExit(main())
