#!/usr/bin/env python3
"""Driver regression tests; fake agents/reporters never exercise the application.

All mutating scenarios use disposable Git repositories. These synthetic driver
fixtures are not bank, provider, integration or live Playwright acceptance.
"""

from __future__ import annotations

import contextlib
import fcntl
import io
import json
import os
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import implement_bil_driver as driver


FAKE_AGENT = r'''
import json, os, re, subprocess, sys, time
from pathlib import Path
prompt = Path(sys.argv[sys.argv.index("--prompt-file")+1]).read_text()
root = Path(sys.argv[sys.argv.index("--cwd")+1])
run = Path(re.search(r"Per-story evidence directory: (.*)", prompt)[1])
phase = re.search(r"Phase: (\w+)\.", prompt)[1]
sid = re.search(r"Story: (BIL-\d+)", prompt)[1]
with (run/"phases.txt").open("a") as f: f.write(phase+"\n")
if os.environ.get("SLEEP_PHASE")==phase:
    (run/"agent.pid").write_text(str(os.getpid()))
    while True: time.sleep(1)
if os.environ.get("FAIL_PHASE")==phase: sys.exit(7)
if os.environ.get("ERROR_PHASE")==phase:
    print(json.dumps({"is_error": True, "type": "result", "subtype": "error_during_execution"})); sys.exit(0)
if phase=="implement":
    ddd = root/"documentation/10-feature-packs/01-billing/08-development-deliverable-documents/EPIC-BIL-EFT"/f"{sid}.md"
    text = ddd.read_text().replace("Pending implementation", "Implemented")
    if os.environ.get("BLOCK_DDD"):
        text = ddd.read_text()
    if "## Implementation Notes" not in text:
        text += "\n## Implementation Notes\nFixture delivery evidence.\n"
    ddd.write_text(text)
    (root/"src/routes/provider/billing").mkdir(parents=True, exist_ok=True)
    (root/"src/routes/provider/billing/+page.svelte").write_text("<h1>billing</h1>\n")
    commands=[]
    for cat in ["unit","integration","playwright"]:
        path="reports/"+cat+(".json" if cat=="playwright" else ".xml")
        if cat=="playwright":
            report=json.dumps({"stats":{"expected":1,"unexpected":0,"flaky":0,"skipped":0},"suites":[{"specs":[{"tests":[{"expectedStatus":"passed","status":"expected","results":[{"status":"passed"}]}]}]}]})
            fmt="playwright-json"
        else:
            report='<testsuite tests="1"><testcase name="driver fixture"/></testsuite>'; fmt="junit"
        if os.environ.get("BAD_REPORT")==cat: report='<testsuite tests="0"/>'
        code="from pathlib import Path;p=Path("+repr(path)+");p.parent.mkdir(exist_ok=True);p.write_text("+repr(report)+")"
        commands.append({"category":cat,"cwd":".","argv":[sys.executable,"-c",code],"reports":[{"path":path,"format":fmt}]})
    commands.append({"category":"quality","cwd":".","argv":[sys.executable,"-c","pass"],"reports":[]})
    (run/"verification-plan.json").write_text(json.dumps({"story":sid,"ui_surfaces":[{"source":"src/routes/provider/billing/+page.svelte","url":"http://localhost:5173/provider/billing"}],"commands":commands}))
if os.environ.get("TOUCH_TOOLING") and phase=="review":
    Path(os.environ["TOUCH_TOOLING"]).write_text("# edited mid run\n")
if phase in ["critique","polish","review","acceptance"]:
    (run/(phase+".md")).write_text("Driver fixture report: "+phase+"\n")
if phase=="acceptance":
    if os.environ.get("DIRTY_ACCEPT"):
        (root/"src/routes/provider/billing/+page.svelte").write_text("untested change\n")
    criteria = json.loads(re.search(r'"criteria_verified":(\[[^\]]*\])', prompt)[1])
    verdict={"story":sid,"status":"verified","stranger_test":"passed","criteria_verified":criteria,"open_blockers":[],"ui_critique":"passed","ui_polish":"passed"}
    if os.environ.get("BLOCK_ACCEPT"):
        verdict["status"]="blocked"; verdict["open_blockers"]=["real prerequisite missing"]
    (run/"acceptance.json").write_text(json.dumps(verdict))
if os.environ.get("CHANGE_HEAD")==phase:
    subprocess.run(["git","commit","--allow-empty","-m","unexpected agent commit"],cwd=root,check=True,stdout=subprocess.DEVNULL)
if os.environ.get("HANG_AFTER")==phase:
    import signal
    def flush(*_):
        (None if os.environ.get("NO_FLUSH") else print(json.dumps({"is_error":True,"subtype":"error_during_execution","stop_reason":"cancelled","errors":["cancelled"]}),flush=True)); os._exit(int(os.environ.get("SIGINT_EXIT","130")))
    signal.signal(signal.SIGINT, flush)
    while True: time.sleep(1)
print(json.dumps({"is_error":False,"type":"result","subtype":"success","result":"fixture phase complete"}))
'''


class RealPackDiscoveryTest(unittest.TestCase):
    def test_all_six_stories_and_allocated_criteria_in_sequence_order(self):
        stories = driver.discover(driver.ROOT)
        self.assertEqual(["BIL-01", "BIL-02", "BIL-03", "BIL-04", "BIL-05", "BIL-06"],
                         [s.sid for s in stories])
        self.assertEqual([1, 2, 3, 4, 5, 6], [s.wave for s in stories])
        self.assertEqual((), stories[0].dependencies)
        self.assertEqual(("BIL-01",), stories[1].dependencies)
        self.assertEqual(("BIL-01", "BIL-03"), stories[3].dependencies)
        self.assertEqual(("BIL-01", "BIL-02", "BIL-03", "BIL-04", "BIL-05"), stories[5].dependencies)
        self.assertEqual(frozenset({f"AC {n}" for n in range(1, 8)} | {"AC 26", "AC 36"}),
                         stories[0].criteria)
        self.assertEqual(frozenset({f"AC {n}" for n in range(7, 15)} | {"AC 31", "AC 32"}),
                         stories[1].criteria)
        self.assertEqual(frozenset(f"AC {n}" for n in range(1, 43)), stories[5].criteria)
        self.assertEqual(frozenset(f"BIL-E{n:02d}" for n in range(1, 6)), stories[5].evidence_gates)
        seen = set()
        for story in stories:
            self.assertTrue(set(story.dependencies) <= seen)
            self.assertTrue(story.browser)
            seen.add(story.sid)

    def test_shell_dry_run_default_and_filter_model_override(self):
        script = driver.ROOT / "scripts/implement-bil-manual-eft-billing.sh"
        env = dict(os.environ)
        env.pop("MODEL", None)
        result = subprocess.run([str(script), "--dry-run"], capture_output=True, text=True,
                                check=True, env=env)
        self.assertIn("model=grok-4.7-high", result.stdout)
        listed = result.stdout.count("[RUN]") + result.stdout.count("[SKIP]")
        self.assertEqual(6, listed)
        result = subprocess.run([str(script), "--only", "BIL-06", "--dry-run",
                                 "--model", "explicit-model"], capture_output=True,
                                text=True, check=True)
        self.assertIn("model=explicit-model", result.stdout)
        self.assertEqual(1, result.stdout.count("[RUN]") + result.stdout.count("[SKIP]"))


class DriverFixture(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.root = self.base / "repo"
        self.root.mkdir()
        self.logs = self.base / "evidence"
        self.agent = self.base / "fake-agent"
        self.agent.write_text(f"#!{sys.executable}\n" + FAKE_AGENT)
        self.agent.chmod(0o755)
        self.env = patch.dict(os.environ, {"AGENT_BIN": str(self.agent),
                                         "LOG_DIR": str(self.logs),
                                         "BIL_SKIP_INFRA_CHECK": "1"}, clear=False)
        self.env.start()
        self.addCleanup(self.env.stop)
        self.dddroot = self.root / driver.DDD
        (self.dddroot / "EPIC-BIL-EFT").mkdir(parents=True)
        self.ddds = {}
        rows = []
        for n, deps in ((1, "None"), (2, "BIL-01")):
            sid = f"BIL-{n:02d}"
            path = self.dddroot / f"EPIC-BIL-EFT/{sid}.md"
            path.write_text(
                f"# {sid} — Fixture story {n}\n\n"
                "| Status | Dependencies | Required evidence |\n"
                "|---|---|---|\n"
                f"| Pending implementation | {deps} | AC {n} |\n")
            self.ddds[sid] = path
            rows.append(f"| [{sid}](EPIC-BIL-EFT/{sid}.md) | Fixture {n} | {deps} |")
        (self.dddroot / "README.md").write_text(
            "# Manual EFT development deliverables\n\n"
            "| Deliverable | Scope | Depends on |\n|---|---|---|\n"
            + "\n".join(rows) + "\n")
        browser = self.root / driver.PACK / "07-test-artifacts/03-playwright-designs"
        browser.mkdir(parents=True)
        (browser / "journey.md").write_text("BIL-01 BIL-02 live-stack-seeded")
        ux = self.root / driver.PACK / "06-ui-ux-design-documents"
        ux.mkdir(parents=True)
        (ux / "README.md").write_text("Provider billing screens")
        (self.root / "src/routes/provider/billing").mkdir(parents=True)
        (self.root / "src/routes/provider/billing/+page.svelte").write_text("original screen\n")
        (self.root / ".gitignore").write_text("reports/\nlogs/\n")
        self.git("init", "-q")
        self.git("config", "user.email", "driver-tests@example.invalid")
        self.git("config", "user.name", "Driver Tests")
        self.git("config", "commit.gpgsign", "false")
        self.git("config", "core.hooksPath", str(self.base / "no-hooks"))
        self.git("add", ".")
        self.git("commit", "-qm", "fixture baseline")
        self.head = self.git("rev-parse", "HEAD")

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.root), *args],
                                       text=True).strip()

    def run_driver(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = driver.main(list(args), root=self.root)
        return code, out.getvalue() + err.getvalue()

    def run_dir(self):
        return next(self.logs.glob("BIL-01-*/state.json")).parent

    def test_end_to_end_gate_order_commit_and_verified_resume_skip(self):
        code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        run = self.run_dir()
        self.assertEqual(["implement", "critique", "polish", "review", "acceptance"],
                         (run / "phases.txt").read_text().splitlines())
        body = self.git("log", "-1", "--format=%B")
        self.assertIn("BIL-Verified: BIL-01", body)
        self.assertNotIn("co-authored-by:", body.lower())
        self.assertFalse(driver.dirty(self.root))
        self.assertEqual("verified", json.loads((run / "state.json").read_text())["status"])
        old_head = self.git("rev-parse", "HEAD")
        code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        self.assertIn("[SKIP]", output)
        self.assertEqual(old_head, self.git("rev-parse", "HEAD"))

    def test_all_dependency_ordered_stories_execute(self):
        code, output = self.run_driver()
        self.assertEqual(0, code, output)
        self.assertEqual(2, output.count("[VERIFIED]"))
        self.assertEqual(2, len(driver.completed(self.root, driver.discover(self.root))))

    def test_dirty_tree_is_preserved_and_no_agent_is_launched(self):
        f = self.root / "unrelated file.txt"
        f.write_text("user work")
        code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("dirty tree left untouched", output)
        self.assertEqual("user work", f.read_text())
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))
        self.assertFalse(list(self.logs.glob("BIL-*")))

    def test_missing_predecessor_cannot_be_bypassed_by_force(self):
        code, output = self.run_driver("--only", "BIL-02", "--force")
        self.assertEqual(1, code)
        self.assertIn("missing verified predecessors", output)
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_ordinary_implemented_subject_is_not_a_verified_checkpoint(self):
        self.git("commit", "--allow-empty", "-qm", "Implemented BIL-01 — unverified")
        self.assertEqual(set(), driver.completed(self.root, driver.discover(self.root)))

    def test_zero_exit_agent_error_blocks_commit(self):
        with patch.dict(os.environ, ERROR_PHASE="implement"):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("agent error", output)
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_phase_failure_stops_before_later_phases(self):
        with patch.dict(os.environ, FAIL_PHASE="critique"):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("agent exited 7", output)
        self.assertEqual(["implement", "critique"],
                         (self.run_dir() / "phases.txt").read_text().splitlines())
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_blocked_acceptance_never_commits_or_starts_next_story(self):
        with patch.dict(os.environ, BLOCK_ACCEPT="1"):
            code, output = self.run_driver()
        self.assertEqual(1, code)
        self.assertIn("acceptance incomplete/blocked", output)
        self.assertNotIn("[RUN] W2", output)
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_source_changed_during_acceptance_invalidates_test_evidence(self):
        with patch.dict(os.environ, DIRTY_ACCEPT="1"):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("modified source after final test", output)
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_zero_test_integration_cannot_complete(self):
        with patch.dict(os.environ, BAD_REPORT="integration"):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("zero/failed/skipped", output)
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_agent_commit_is_detected_without_resetting_it(self):
        with patch.dict(os.environ, CHANGE_HEAD="implement"):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("Agent changed HEAD", output)
        self.assertNotEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_resume_restarts_every_gate_with_original_uncommitted_slice(self):
        with patch.dict(os.environ, FAIL_PHASE="review"):
            code, _ = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        oldrun = self.run_dir()
        code, output = self.run_driver("--only", "BIL-01", "--resume-run", str(oldrun))
        self.assertEqual(0, code, output)
        self.assertIn("[VERIFIED]", output)
        self.assertFalse(driver.dirty(self.root))
        runs = list(self.logs.glob("*-resume/phases.txt"))
        self.assertEqual(1, len(runs))
        self.assertEqual(5, len(runs[0].read_text().splitlines()))

    def test_resume_from_phase_reuses_earlier_evidence_and_reruns_gates(self):
        with patch.dict(os.environ, FAIL_PHASE="review"):
            code, _ = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        oldrun = self.run_dir()
        (oldrun / "polish.md").write_text("saved polish report\n")
        (oldrun / "acceptance.json").write_text("{}")
        code, output = self.run_driver("--only", "BIL-01", "--resume-run", str(oldrun),
                                       "--from-phase", "review")
        self.assertEqual(0, code, output)
        self.assertIn("[VERIFIED]", output)
        newrun = next(self.logs.glob("*-resume"))
        phases = (newrun / "phases.txt").read_text().split()
        self.assertEqual(["review", "acceptance"], [p.split(":")[-1] for p in phases][-2:])
        self.assertEqual(1, phases.count("implement"))
        self.assertEqual("saved polish report\n", (newrun / "polish.md").read_text())
        self.assertNotEqual("{}", (newrun / "acceptance.json").read_text())
        self.assertEqual("review", json.loads((newrun / "resumed-from.json").read_text())["from_phase"])

    def test_from_phase_requires_resume_and_saved_evidence(self):
        code, output = self.run_driver("--only", "BIL-01", "--from-phase", "review")
        self.assertEqual(1, code)
        self.assertIn("requires --resume-run", output)
        with patch.dict(os.environ, FAIL_PHASE="polish"):
            code, _ = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        code, output = self.run_driver("--only", "BIL-01", "--resume-run",
                                       str(self.run_dir()), "--from-phase", "acceptance")
        self.assertEqual(1, code)
        self.assertIn("lacks", output)

    def test_finished_but_idle_agent_is_interrupted_with_sigint_and_story_completes(self):
        env = {"HANG_AFTER": "review", "AGENT_IDLE_SECONDS": "1", "AGENT_POLL_SECONDS": "0.5"}
        with patch.dict(os.environ, env):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        self.assertIn("review: reports present and idle", output)
        self.assertIn("[VERIFIED]", output)
        self.assertIn("review", next(self.logs.glob("*/idle-interrupts.txt")).read_text())

    def test_guard_interrupted_agent_that_flushed_cancelled_json_is_accepted(self):
        env = {"HANG_AFTER": "review", "SIGINT_EXIT": "130", "AGENT_IDLE_SECONDS": "1",
               "AGENT_POLL_SECONDS": "0.5"}
        with patch.dict(os.environ, env):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        self.assertIn("[VERIFIED]", output)

    def test_guard_interrupted_agent_with_reports_but_no_flushed_result_continues(self):
        env = {"HANG_AFTER": "review", "NO_FLUSH": "1", "SIGINT_EXIT": "130",
               "AGENT_IDLE_SECONDS": "1", "AGENT_POLL_SECONDS": "0.5"}
        with patch.dict(os.environ, env):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        self.assertIn("guard interrupt after reports", output)

    def test_implement_phase_uses_the_longer_quiet_threshold(self):
        env = {"HANG_AFTER": "implement", "AGENT_IDLE_SECONDS": "1",
               "AGENT_IMPLEMENT_IDLE_SECONDS": "60", "AGENT_HARD_TIMEOUT_SECONDS": "3",
               "AGENT_POLL_SECONDS": "0.5"}
        with patch.dict(os.environ, env):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        self.assertNotIn("implement: reports present and idle", output)
        self.assertIn("no completion after 3s", output)

    def test_agent_that_never_reports_is_stopped_at_the_hard_timeout(self):
        env = {"SLEEP_PHASE": "implement", "AGENT_HARD_TIMEOUT_SECONDS": "1",
               "AGENT_POLL_SECONDS": "0.5"}
        with patch.dict(os.environ, env):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("no completion after 1s", output)
        self.assertEqual([], list(self.logs.glob("*/verification-results.json")))

    def test_open_done_definition_fails_before_verification_with_the_fix_named(self):
        with patch.dict(os.environ, {"BLOCK_DDD": "1"}):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("Before verification", output)
        self.assertIn("--from-phase implement", output)
        self.assertIn("--rebaseline", output)
        self.assertEqual([], list(self.logs.glob("*/verify-*.log")))

    def test_docker_preflight_blocks_integration_plans_early(self):
        story = driver.discover(self.root)[0]
        plan = {"commands": [{"category": "integration"}]}
        with patch.dict(os.environ, {"BIL_SKIP_INFRA_CHECK": ""}):
            with patch.object(driver, "ddd_issues", return_value=[]), \
                    patch.object(driver.subprocess, "run",
                                 return_value=subprocess.CompletedProcess([], 1)):
                with self.assertRaisesRegex(driver.Blocked, "Docker is unavailable"):
                    driver.preflight_before_verify(story, plan)

    def test_blocked_story_prints_resume_command_and_records_timings_and_phase(self):
        with patch.dict(os.environ, FAIL_PHASE="review"):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("--from-phase review", output)
        self.assertIn("--rebaseline", output)
        run = self.run_dir()
        self.assertEqual("review", json.loads((run / "state.json").read_text())["phase"])
        self.assertIn("implement", json.loads((run / "timings.json").read_text()))

    def test_prompts_carry_the_driver_gates(self):
        story = driver.discover(self.root)[0]
        text = driver.prompt(self.root, story, "implement", self.base / "run")
        for required in ["Driver gates", "§13 item by item", "blocked and dark",
                         "AGENT_IDLE_SECONDS", "getConfig"]:
            self.assertIn(required, text)

    def test_driver_tooling_edited_mid_run_is_never_swept_into_the_story_commit(self):
        (self.root / "scripts").mkdir()
        tool = self.root / "scripts/implement_bil_driver.py"
        tool.write_text("# tooling\n")
        self.git("add", "-A")
        self.git("commit", "-qm", "tooling baseline")
        with patch.dict(os.environ, {"TOUCH_TOOLING": str(tool)}):
            code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("Driver tooling changed during the story run", output)
        self.assertNotIn("Implemented BIL-01", self.git("log", "-1", "--format=%s"))

    def test_resume_refuses_additional_unrelated_edits(self):
        with patch.dict(os.environ, FAIL_PHASE="review"):
            self.run_driver("--only", "BIL-01")
        (self.root / "user.txt").write_text("keep")
        code, output = self.run_driver("--only", "BIL-01", "--resume-run", str(self.run_dir()))
        self.assertEqual(1, code)
        self.assertIn("Resume baseline differs", output)
        self.assertEqual("keep", (self.root / "user.txt").read_text())

    def test_stop_requested_launches_no_agent(self):
        self.logs.mkdir()
        (self.logs / "STOP_REQUESTED").touch()
        code, output = self.run_driver()
        self.assertEqual(1, code)
        self.assertIn("STOP_REQUESTED", output)
        self.assertFalse(list(self.logs.glob("BIL-*")))

    def test_repository_lock_protects_even_with_another_log_directory(self):
        lockpath = self.root / self.git("rev-parse", "--git-path", "bil-implementation.lock")
        with lockpath.open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with patch.dict(os.environ, LOG_DIR=str(self.base / "other-evidence")):
                code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(1, code)
        self.assertIn("repository lock", output)
        self.assertEqual(self.head, self.git("rev-parse", "HEAD"))

    def test_sigterm_stops_active_agent_and_records_interrupted_state(self):
        scripts = self.root / "scripts"
        scripts.mkdir()
        cli = scripts / "implement_bil_driver.py"
        cli.write_text(Path(driver.__file__).read_text())
        self.git("add", "scripts")
        self.git("commit", "-qm", "fixture driver")
        env = dict(os.environ, SLEEP_PHASE="implement")
        with subprocess.Popen([sys.executable, str(cli), "--only", "BIL-01"],
                              cwd=self.root, env=env, stdout=subprocess.PIPE,
                              stderr=subprocess.PIPE, text=True) as process:
            try:
                deadline = time.monotonic() + 5
                pidfiles = []
                while time.monotonic() < deadline:
                    pidfiles = list(self.logs.glob("BIL-01-*/agent.pid"))
                    if pidfiles:
                        break
                    time.sleep(0.02)
                self.assertTrue(pidfiles, "Agent did not start")
                childpid = int(pidfiles[0].read_text())
                process.terminate()
                process.communicate(timeout=5)
                self.assertEqual(130, process.returncode)
                state = json.loads((pidfiles[0].parent / "state.json").read_text())
                self.assertEqual("interrupted", state["status"])
                with self.assertRaises(ProcessLookupError):
                    os.kill(childpid, 0)
            finally:
                if process.poll() is None:
                    process.kill()
                    process.wait()

    def test_modified_screen_cannot_hide_behind_no_ui_allocation(self):
        story = driver.discover(self.root)[0]
        story = driver.Story(story.sid, 1, story.path, story.title, (), story.criteria, False,
                             story.evidence_gates)
        screen = self.root / "src/routes/provider/billing/New.svelte"
        screen.write_text("new screen")
        with self.assertRaisesRegex(driver.Blocked, "requires concrete built screens"):
            driver.validate_plan(self.root, story, {"story": story.sid, "ui_surfaces": [], "commands": []})

    def test_malformed_plan_objects_fail_closed(self):
        story = driver.discover(self.root)[0]
        for plan in [
            {"story": story.sid, "ui_surfaces": [None], "commands": []},
            {"story": story.sid, "ui_surfaces": [{"url": "http://localhost/", "source": []}], "commands": []},
            {"story": story.sid, "ui_surfaces": [{"url": "http://localhost/", "source": "src/routes/provider/billing/+page.svelte"}], "commands": [None]},
        ]:
            with self.subTest(plan=plan), self.assertRaises(driver.Blocked):
                driver.validate_plan(self.root, story, plan)

    def test_invalid_filters_are_errors(self):
        for args in [("--only", "BIL-99"), ("--wave", "99"),
                     ("--only", "BIL-01", "--start-from", "BIL-02")]:
            with self.subTest(args=args):
                code, _ = self.run_driver(*args, "--dry-run")
                self.assertEqual(1, code)

    def test_duplicate_missing_and_inverted_sequence_are_rejected(self):
        path = self.dddroot / "README.md"
        original = path.read_text()
        variants = [original.replace("| [BIL-02]", "| [BIL-01]"),
                    original.replace("| BIL-01 |", "| BIL-02 |")]
        for text in variants:
            path.write_text(text)
            with self.subTest(text=text), self.assertRaises(driver.Blocked):
                driver.discover(self.root)

    def test_prompts_are_self_contained_and_invoke_both_ui_skills(self):
        story = driver.discover(self.root)[0]
        run = self.base / "run"
        common = driver.prompt(self.root, story, "implement", run)
        for required in [str(self.root), str(story.path.relative_to(self.root)),
                         "could a competent stranger", "page.request",
                         "unit", "Testcontainers", "DDD", "verification-plan.json"]:
            target = driver.prompt(self.root, story, "acceptance", run) if required.startswith("could") else common
            self.assertIn(required, target)
        self.assertIn("Run /impeccable critique", driver.prompt(self.root, story, "critique", run))
        self.assertIn("Run /impeccable polish", driver.prompt(self.root, story, "polish", run))

    def test_stale_report_and_missing_layers_are_rejected(self):
        story = driver.discover(self.root)[0]
        run = self.base / "run"
        run.mkdir()
        report = self.root / "old.xml"
        report.write_text('<testsuite><testcase name="old"/></testsuite>')
        plan = {"story": story.sid, "ui_surfaces": [{"source": "src/routes/provider/billing/+page.svelte",
                                                    "url": "http://localhost/"}],
                "commands": [{"category": "unit", "cwd": ".", "argv": [sys.executable, "-c", "pass"],
                              "reports": [{"path": "old.xml", "format": "junit"}]}]}
        with self.assertRaisesRegex(driver.Blocked, "categories missing"):
            driver.validate_plan(self.root, story, plan)
        story = driver.Story(story.sid, 1, story.path, story.title, (), story.criteria, False,
                             story.evidence_gates)
        plan["ui_surfaces"] = []
        plan["commands"].append({"category": "integration", "cwd": ".", "argv": [sys.executable, "-c", "pass"],
                                 "reports": [{"path": "new.xml", "format": "junit"}]})
        with self.assertRaisesRegex(driver.Blocked, "stale test report"):
            driver.verify(self.root, story, plan, run)

    def test_dry_run_skips_verified_checkpoint(self):
        code, output = self.run_driver("--dry-run")
        self.assertEqual(0, code, output)
        self.assertEqual(2, output.count("[RUN]"))
        self.assertEqual(0, output.count("[SKIP]"))
        code, output = self.run_driver("--only", "BIL-01")
        self.assertEqual(0, code, output)
        code, output = self.run_driver("--dry-run")
        self.assertEqual(0, code, output)
        self.assertIn("[SKIP] W1 BIL-01", output)
        self.assertIn("[RUN] W2 BIL-02", output)

    def test_ddd_issues_name_pending_status_and_missing_notes(self):
        story = driver.discover(self.root)[0]
        issues = driver.ddd_issues(story)
        self.assertTrue(any("Pending implementation" in issue for issue in issues))
        self.assertTrue(any("Implementation Notes" in issue for issue in issues))
        story.path.write_text(story.path.read_text().replace("Pending implementation", "Implemented")
                              + "\n## Implementation Notes\nDone.\n")
        self.assertEqual([], driver.ddd_issues(story))

    def test_vitest_commands_get_junit_reporter_and_report(self):
        run = self.base / "r"
        plan = {"commands": [
            {"category": "unit", "cwd": ".", "reports": [],
             "argv": ["npm", "run", "test:unit", "--", "src/a.test.ts"]},
            {"category": "integration", "cwd": ".", "reports": [],
             "argv": ["npm", "run", "test:integration", "src/b.integration.test.ts"]},
            {"category": "quality", "cwd": ".", "reports": [],
             "argv": ["npm", "run", "check"]}]}
        self.assertTrue(driver.normalize_plan(plan, run))
        first, second, quality = plan["commands"]
        self.assertIn("--reporter=junit", first["argv"])
        self.assertEqual([{"path": f"{run}/vitest-01.junit.xml", "format": "junit"}], first["reports"])
        self.assertEqual("--", second["argv"][3])
        self.assertIn("--reporter=junit", second["argv"])
        self.assertEqual(["npm", "run", "check"], quality["argv"])
        self.assertFalse(driver.normalize_plan(plan, run))

    def test_resume_needs_rebaseline_for_a_tree_edited_since_it_was_saved(self):
        with patch.dict(os.environ, FAIL_PHASE="review"):
            self.run_driver("--only", "BIL-01")
        run = self.run_dir()
        (self.root / "note.txt").write_text("intended edit")
        code, output = self.run_driver("--only", "BIL-01", "--resume-run", str(run))
        self.assertEqual(1, code)
        self.assertIn("add --rebaseline", output)
        self.assertIn("note.txt", output)
        code, output = self.run_driver("--only", "BIL-01", "--resume-run", str(run),
                                       "--rebaseline")
        self.assertEqual(0, code, output)
        self.assertIn("rebaselining", output)

    def test_rebaseline_requires_resume_run(self):
        code, output = self.run_driver("--only", "BIL-01", "--rebaseline")
        self.assertEqual(1, code)
        self.assertIn("--rebaseline requires --resume-run", output)


class ReportTests(unittest.TestCase):
    def test_junit_skipped_failed_empty_and_suite_failures_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "test.xml"
            for xml in ["<testsuite/>", '<testsuite><testcase><skipped/></testcase></testsuite>',
                        '<testsuite><testcase><failure/></testcase></testsuite>',
                        '<testsuite errors="1"><testcase/></testsuite>']:
                path.write_text(xml)
                with self.subTest(xml=xml), self.assertRaises(driver.Blocked):
                    driver.report_counts(path, "junit")

    def test_playwright_summary_cannot_hide_empty_or_expected_failure_detail(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "playwright.json"
            path.write_text(json.dumps({"stats": {"expected": 1, "unexpected": 0, "flaky": 0, "skipped": 0},
                                        "suites": []}))
            with self.assertRaises(driver.Blocked):
                driver.report_counts(path, "playwright-json")


if __name__ == "__main__":
    unittest.main()
