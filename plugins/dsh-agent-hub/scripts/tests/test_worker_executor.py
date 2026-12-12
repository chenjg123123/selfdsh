"""Unit tests for scripts/worker_executor.py (the exchange-side executor). Stdlib only.

    python -m unittest discover -s plugins/dsh-agent-hub/scripts/tests -v

No network, no hub: each test builds a throw-away exchange folder, writes a task.json
exactly like agent_client.py does, runs one task and checks the result.json the client
would upload. DSH_TEST_TMP overrides the base folder.
"""
import hashlib
import json
import os
import shutil
import sys
import tempfile
import time
import unittest
import uuid

try:
    worker_executor  # noqa: F821 -- an exec-based runner may inject the module
except NameError:
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    import worker_executor

we = worker_executor


def mkdtemp():
    base = os.environ.get("DSH_TEST_TMP") or tempfile.gettempdir()
    path = os.path.join(base, "dsh-we-" + uuid.uuid4().hex[:12])
    os.makedirs(path)
    return path


class Exchange:
    """A minimal exchange folder + one executor on it."""

    def __init__(self, workspace, **kwargs):
        self.root = mkdtemp()
        self.workspace = workspace
        self.logs = []
        self.ex = we.Executor(self.root, self.logs.append, **kwargs)
        self.ex.ensure_boxes()

    def task(self, task_id, instruction="", title="t", type="custom", context=None, workspace=None, duties=None,
             inputs=None, files=None, claim_and_handle=True):
        d = os.path.join(self.root, "inbox", task_id)
        os.makedirs(d, exist_ok=True)
        for name, content in (files or {}).items():
            p = os.path.join(d, name)
            os.makedirs(os.path.dirname(p), exist_ok=True)
            mode = "wb" if isinstance(content, (bytes, bytearray)) else "w"
            if mode == "wb":
                with open(p, "wb") as f:
                    f.write(content)
            else:
                with open(p, "w", encoding="utf-8", newline="\n") as f:
                    f.write(content)
        task = {"protocol": we.PROTOCOL, "task_id": task_id, "type": type, "title": title,
                "instruction": instruction, "workspace": "dsh-warroom",
                "workspace_path": workspace if workspace is not None else self.workspace,
                "inputs": list(inputs or []), "output": {}, "context": context or {}, "attempt": 1,
                "exchange": {"result_dir": f"outbox/{task_id}", "failed_dir": f"failed/{task_id}"}}
        if duties is not None:
            task["duties"] = duties
        with open(os.path.join(d, "task.json"), "w", encoding="utf-8", newline="\n") as f:
            f.write(json.dumps(task, ensure_ascii=False, indent=2))
        if not claim_and_handle:
            return True
        return self.ex.claim(task_id) and self.ex.handle(task_id)

    def result(self, task_id, box="outbox"):
        path = os.path.join(self.root, box, task_id, "result.json")
        with open(path, encoding="utf-8") as f:
            return json.load(f)

    def read_file(self, task_id, name, box="outbox"):
        with open(os.path.join(self.root, box, task_id, name), encoding="utf-8") as f:
            return f.read()

    def cleanup(self):
        shutil.rmtree(self.root, ignore_errors=True)


class ExecutorTest(unittest.TestCase):
    def setUp(self):
        self.ws = mkdtemp()
        self.x = Exchange(self.ws)

    def tearDown(self):
        self.x.cleanup()
        shutil.rmtree(self.ws, ignore_errors=True)

    # --- file action ------------------------------------------------------
    def test_file_action_reports_real_size_sha256_and_line(self):
        body = "alpha\nbravo\ncharlie\ndelta\n"
        path = os.path.join(self.ws, "data.txt")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(body)
        instruction = ("工作区根是 . 请只读：计算文件 data.txt 的 sha256 和字节大小，"
                       "并取第 3 行的完整原文。")
        self.x.task("t-file", instruction)
        r = self.x.result("t-file")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn(f"sha256: {hashlib.sha256(body.encode()).hexdigest()}", r["summary"])
        self.assertIn(f"size_bytes: {len(body.encode())}", r["summary"])
        self.assertIn("line3: charlie", r["summary"])
        self.assertIn("sha256:", self.x.read_file("t-file", "summary.md"))

    def test_file_beats_workspace_root_when_both_are_named(self):
        path = os.path.join(self.ws, "README.md")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("# title\nsecond line\n")
        self.x.task("t-rank", f"工作区根是 {self.ws}。计算文件 README.md 的 sha256 并取第 2 行的原文。")
        r = self.x.result("t-rank")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("line2: second line", r["summary"])
        self.assertIn("path: " + os.path.join(self.ws, "README.md"), r["summary"])

    def test_naming_a_folder_is_refused(self):
        self.x.task("t-dir", f"读取 {self.ws} 的内容和 sha256", title="读目录")
        r = self.x.result("t-dir", "failed")
        self.assertEqual(r["error"]["code"], "IS_DIRECTORY")

    def test_file_action_absolute_path_and_missing_file(self):
        path = os.path.join(self.ws, "abs.txt")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("x\n")
        self.x.task("t-abs", f"读 {path}，回报 sha256", title="读文件")
        self.assertEqual(self.x.result("t-abs")["status"], "completed")
        self.x.task("t-missing", f"读 {os.path.join(self.ws, 'nope.txt')} 的 sha256")
        r = self.x.result("t-missing", "failed")
        self.assertEqual(r["error"]["code"], "FILE_NOT_FOUND")

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_file_read_outside_roots_is_refused(self):
        self.x.task("t-out", "读取 C:\\Windows\\win.ini 并回报 sha256")
        r = self.x.result("t-out", "failed")
        self.assertEqual(r["error"]["code"], "PATH_OUTSIDE_WORKSPACE")

    def test_file_read_outside_roots_cross_platform(self):
        other = mkdtemp()
        try:
            outside = os.path.join(other, "outside.txt")
            with open(outside, "w", encoding="utf-8") as f:
                f.write("secret\n")
            self.x.task("t-out-x", f"读取 {outside} 并回报 sha256")
            r = self.x.result("t-out-x", "failed")
            self.assertEqual(r["error"]["code"], "PATH_OUTSIDE_WORKSPACE")
        finally:
            shutil.rmtree(other, ignore_errors=True)

    def test_credential_file_is_refused(self):
        path = os.path.join(self.ws, "agent.token")
        with open(path, "w", encoding="utf-8") as f:
            f.write("dsh" + "a_fake_fake\n")
        self.x.task("t-secret", f"读出 {path} 的内容和 sha256")
        r = self.x.result("t-secret", "failed")
        self.assertEqual(r["error"]["code"], "SECRET_FILE")

    # --- script action ----------------------------------------------------
    def test_script_from_fence_is_written_and_run(self):
        instruction = ("请写一个 Python 脚本 out/probe.py 并运行，把 stdout 回传：\n"
                       "```python\nprint('sum', 2 + 3)\n```\n")
        self.x.task("t-script", instruction, type="code")
        r = self.x.result("t-script")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("exit_code: 0", r["summary"])
        self.assertIn("sum 5", r["summary"])
        script = os.path.join(self.ws, "out", "probe.py")
        self.assertTrue(os.path.isfile(script), script)
        with open(script, encoding="utf-8") as f:
            self.assertIn("print('sum', 2 + 3)", f.read())

    def test_script_failing_exit_code_is_failed(self):
        instruction = "写并运行这个脚本：\n```python\nimport sys\nprint('boom')\nsys.exit(3)\n```\n"
        self.x.task("t-script-fail", instruction, type="code")
        r = self.x.result("t-script-fail", "failed")
        self.assertEqual(r["status"], "failed")
        self.assertEqual(r["error"]["code"], "EXIT_CODE")
        self.assertIn("boom", r["summary"])

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_script_outside_workspace_is_refused(self):
        instruction = ("写并运行脚本：\n```python\nprint(1)\n```\n写到 C:\\Windows\\Temp\\x\\p.py")
        self.x.task("t-script-out", instruction, type="code")
        r = self.x.result("t-script-out", "failed")
        self.assertEqual(r["error"]["code"], "PATH_OUTSIDE_WORKSPACE")

    def test_script_outside_workspace_cross_platform(self):
        other = mkdtemp()
        try:
            outside = os.path.join(other, "p.py")
            instruction = f"写并运行脚本：\n```python\nprint(1)\n```\n写到 {outside}"
            self.x.task("t-script-out-x", instruction, type="code")
            r = self.x.result("t-script-out-x", "failed")
            self.assertEqual(r["error"]["code"], "PATH_OUTSIDE_WORKSPACE")
        finally:
            shutil.rmtree(other, ignore_errors=True)

    # --- run action -------------------------------------------------------
    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_run_marker_command(self):
        self.x.task("t-run", "命令: Get-ChildItem -Name; Write-Output 'exit-ok'", title="跑命令")
        r = self.x.result("t-run")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("exit_code: 0", r["summary"])
        self.assertIn("exit-ok", r["summary"])

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_run_fenced_command(self):
        instruction = "请在 ${PWD} 运行下面这行命令并回报退出码：\n```pwsh\nWrite-Output \"fence-ok\"\n```\n"
        self.x.task("t-run-fence", instruction)
        r = self.x.result("t-run-fence")
        self.assertIn("fence-ok", r["summary"])

    def test_denied_command_is_refused(self):
        self.x.task("t-deny", "命令: Remove-Item -Recurse -Force .\\out")
        r = self.x.result("t-deny", "failed")
        self.assertEqual(r["error"]["code"], "COMMAND_DENIED")

    def test_a_coder_runs_nothing_and_hands_the_task_back(self):
        self.x.task("t-coder", "命令: Write-Output 'hi'", title="跑命令", duties={"role": "coder", "can": ["改代码"], "cannot": ["执行命令或脚本"]})
        r = self.x.result("t-coder", "outbox")
        self.assertEqual(r["status"], "partial", r)
        self.assertEqual(r["error"]["code"], "ROLE_OUT_OF_SCOPE")
        self.assertIn("越界", r["needs_input"])
        self.assertIn("改派给 worker", r["needs_input"])

    def test_a_coder_refuses_script_as_partial_with_needs_input(self):
        self.x.task("t-coder-script", "请写并运行脚本：\n```python\nprint(1)\n```", title="跑脚本",
                    duties={"role": "coder", "can": ["改代码"], "cannot": ["执行命令或脚本"]})
        r = self.x.result("t-coder-script", "outbox")
        self.assertEqual(r["status"], "partial", r)
        self.assertEqual(r["error"]["code"], "ROLE_OUT_OF_SCOPE")
        self.assertIn("越界", r["needs_input"])

    def test_denied_git_push_is_refused(self):
        self.x.task("t-deny-git", "命令: git push --force origin main")
        self.assertEqual(self.x.result("t-deny-git", "failed")["error"]["code"], "COMMAND_DENIED")

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_command_timeout(self):
        ex = we.Executor(self.x.root, self.x.logs.append, default_timeout=1)
        ex.ensure_boxes()
        d = os.path.join(self.x.root, "inbox", "t-slow")
        os.makedirs(d)
        with open(os.path.join(d, "task.json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump({"task_id": "t-slow", "type": "custom", "title": "slow", "instruction": "",
                       "workspace_path": self.ws, "context": {"executor": {
                           "action": "run", "cmd": "Start-Sleep -Seconds 20"}}}, f)
        ex.claim("t-slow")
        ex.handle("t-slow")
        r = self.x.result("t-slow", "failed")
        self.assertEqual(r["error"]["code"], "EXEC_TIMEOUT")

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_cwd_outside_workspace_is_refused(self):
        self.x.task("t-cwd", "run it", context={"executor": {"action": "run", "cmd": "Write-Output hi",
                                                             "cwd": "C:\\Windows"}})
        self.assertEqual(self.x.result("t-cwd", "failed")["error"]["code"], "PATH_OUTSIDE_WORKSPACE")

    def test_cwd_outside_workspace_cross_platform(self):
        other = mkdtemp()
        try:
            self.x.task("t-cwd-x", "run it", context={"executor": {"action": "run", "cmd": "echo hi",
                                                                   "cwd": other}})
            self.assertEqual(self.x.result("t-cwd-x", "failed")["error"]["code"], "PATH_OUTSIDE_WORKSPACE")
        finally:
            shutil.rmtree(other, ignore_errors=True)

    # --- unsupported / planning -------------------------------------------
    def test_unsupported_instruction_fails_honestly(self):
        self.x.task("t-none", "帮我看看这个项目做得怎么样，给点建议")
        r = self.x.result("t-none", "failed")
        self.assertEqual(r["status"], "failed")
        self.assertEqual(r["error"]["code"], "UNSUPPORTED_TASK")
        self.assertFalse(r["error"]["retryable"])

    def test_unknown_action_in_context(self):
        self.x.task("t-badact", "", context={"executor": {"action": "browse", "url": "https://example.com"}})
        self.assertEqual(self.x.result("t-badact", "failed")["error"]["code"], "UNSUPPORTED_TASK")

    def test_plan_from_instruction_variants(self):
        cases = [
            ("读文件 a/b/c.py 的 sha256 和第 12 行", "file"),
            ("请写一个脚本，内容如下：\n```python\nprint(1)\n```", "script"),
            ("命令: Get-Date", "run"),
        ]
        for text, action in cases:
            spec, note = we.parse_instruction({"instruction": text, "title": "", "type": "code"})
            self.assertIsNotNone(spec, text)
            self.assertEqual(spec["action"], action, f"{text} -> {spec}")
            self.assertTrue(note)

    def test_line_extraction(self):
        self.assertEqual(we.extract_lines("第 352 行的原文"), [352])
        self.assertEqual(we.extract_lines("line 7 and 第 9 行"), [7, 9])
        self.assertEqual(we.extract_lines("第 3-5 行"), [3, 4, 5])
        self.assertEqual(we.extract_lines("没有行号"), [])

    # --- bookkeeping ------------------------------------------------------
    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_working_folder_is_cleaned_and_marker_written(self):
        self.x.task("t-clean", "命令: Write-Output ok")
        self.assertEqual(self.x.result("t-clean")["status"], "completed")
        self.assertFalse(os.path.exists(os.path.join(self.x.root, "working", "t-clean")))
        self.assertIn("worker_executor/", self.x.result("t-clean")["executor"]["version"])

    def test_stale_working_task_is_failed_not_rerun(self):
        d = os.path.join(self.x.root, "working", "t-stale")
        os.makedirs(d)
        with open(os.path.join(d, "task.json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump({"task_id": "t-stale", "workspace_path": self.ws, "context": {}}, f)
        with open(os.path.join(d, we.START_MARK), "w", encoding="utf-8") as f:
            f.write('{"pid": 1}')
        self.assertEqual(self.x.ex.adopt_or_fail_stale(), 1)
        r = self.x.result("t-stale", "failed")
        self.assertEqual(r["error"]["code"], "EXECUTOR_INTERRUPTED")
        self.assertFalse(os.path.exists(d))

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_token_shaped_output_is_redacted(self):
        tok = "dsh" + "a_abcdefghijklmnop1234567890"
        self.x.task("t-token", f"命令: Write-Output '{tok}'")
        r = self.x.result("t-token")
        self.assertNotIn(tok, r["summary"])
        self.assertIn("***[redacted]", r["summary"])

    @unittest.skipUnless(sys.platform == "win32", "Windows-only test")
    def test_output_truncation(self):
        ex = we.Executor(self.x.root, self.x.logs.append, output_max=200)
        ex.ensure_boxes()
        d = os.path.join(self.x.root, "inbox", "t-big")
        os.makedirs(d)
        with open(os.path.join(d, "task.json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump({"task_id": "t-big", "type": "custom", "title": "big", "instruction": "",
                       "workspace_path": self.ws, "context": {"executor": {
                           "action": "run", "cmd": "1..5000 | ForEach-Object { $_ }"}}}, f)
        ex.claim("t-big")
        ex.handle("t-big")
        text = self.x.read_file("t-big", "stdout.txt")
        self.assertLessEqual(len(text), 400)
        self.assertIn("chars truncated", text)

    def test_child_environment_is_sanitised(self):
        os.environ["DSH_SHOULD_NOT_LEAK"] = "secret-value"
        try:
            # the deny list refuses $env: outright; the ALLOW-LIST environment is the
            # second line of defence, proven here with a script that prints os.environ
            instruction = ("写并运行这个脚本：\n```python\nimport os\n"
                           "print('[' + os.environ.get('DSH_SHOULD_NOT_LEAK', '') + ']')\n```\n")
            self.x.task("t-env", instruction, type="code")
            r = self.x.result("t-env")
            self.assertEqual(r["status"], "completed", r)
            self.assertIn("[]", r["summary"])
            self.assertNotIn("secret-value", r["summary"])
        finally:
            del os.environ["DSH_SHOULD_NOT_LEAK"]

    def test_env_reading_command_is_denied(self):
        self.x.task("t-env-deny", "命令: Write-Output \"[$env:DSH_SHOULD_NOT_LEAK]\"")
        self.assertEqual(self.x.result("t-env-deny", "failed")["error"]["code"], "COMMAND_DENIED")

    def test_invalid_output_file_name_is_skipped(self):
        # a directive cannot inject an output name here; assert the guard directly
        self.assertFalse(we.FILE_NAME_RE.fullmatch("../evil"))
        self.assertFalse(we.FILE_NAME_RE.fullmatch("a/b"))
        self.assertTrue(we.FILE_NAME_RE.fullmatch("summary.md"))


class MissingWorkspaceTest(unittest.TestCase):
    """Regression: a task dispatched without `workspace` must say so, not "allowed roots (none)"."""

    def setUp(self):
        self.ws = mkdtemp()
        self.root = mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.ws, ignore_errors=True)
        shutil.rmtree(self.root, ignore_errors=True)

    def handle(self, task_id, context, workspace_path=None, available_workspaces=None, **kwargs):
        ex = we.Executor(self.root, lambda message: None, **kwargs)
        ex.ensure_boxes()
        task = {"protocol": we.PROTOCOL, "task_id": task_id, "type": "custom", "title": "t",
                "instruction": "", "workspace": None, "workspace_path": workspace_path,
                "inputs": [], "output": {}, "context": {"executor": context}, "attempt": 1,
                "exchange": {"result_dir": f"outbox/{task_id}", "failed_dir": f"failed/{task_id}"}}
        if available_workspaces is not None:
            task["available_workspaces"] = available_workspaces
        d = os.path.join(self.root, "inbox", task_id)
        os.makedirs(d)
        with open(os.path.join(d, "task.json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(task, f, ensure_ascii=False, indent=2)
        self.assertTrue(ex.claim(task_id))
        ex.handle(task_id)
        for box in ("outbox", "failed"):
            path = os.path.join(self.root, box, task_id, "result.json")
            if os.path.isfile(path):
                with open(path, encoding="utf-8") as f:
                    return json.load(f)
        self.fail(f"no result.json for {task_id}")

    def test_workspaces_configured_but_task_has_none_is_a_named_error(self):
        r = self.handle("t-nows", {"action": "file", "path": os.path.join(self.ws, "data.txt")},
                        workspace_path=None, workspaces=["dsh-warroom", "other-ws"])
        self.assertEqual(r["status"], "failed", r)
        self.assertEqual(r["error"]["code"], "WORKSPACE_NOT_SPECIFIED")
        self.assertIn("dsh-warroom, other-ws", r["error"]["message"])
        self.assertIn("workspace=<name>", r["error"]["message"])

    def test_available_workspaces_in_task_json_also_triggers_named_error(self):
        r = self.handle("t-avail", {"action": "file", "path": os.path.join(self.ws, "data.txt")},
                        workspace_path=None, available_workspaces=["dsh-warroom", "other-ws"], workspaces=())
        self.assertEqual(r["status"], "failed", r)
        self.assertEqual(r["error"]["code"], "WORKSPACE_NOT_SPECIFIED")
        self.assertIn("dsh-warroom, other-ws", r["error"]["message"])

    def test_run_without_cwd_also_names_the_missing_workspace(self):
        r = self.handle("t-nows-run", {"action": "run", "cmd": "echo hi"},
                        workspace_path=None, workspaces=["dsh-warroom"])
        self.assertEqual(r["status"], "failed", r)
        self.assertEqual(r["error"]["code"], "WORKSPACE_NOT_SPECIFIED")
        self.assertIn("dsh-warroom", r["error"]["message"])

    def test_task_with_its_workspace_still_runs(self):
        path = os.path.join(self.ws, "data.txt")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("hello\n")
        r = self.handle("t-ws", {"action": "file", "path": path},
                        workspace_path=self.ws, workspaces=["dsh-warroom"])
        self.assertEqual(r["status"], "completed", r)
        self.assertIn(os.path.basename(path), r["summary"])

    def test_worker_without_workspaces_is_untouched(self):
        path = os.path.join(self.ws, "data.txt")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("hello\n")
        r = self.handle("t-old", {"action": "file", "path": path}, workspace_path=None, workspaces=())
        self.assertEqual(r["error"]["code"], "PATH_OUTSIDE_WORKSPACE")
        self.assertIn("allowed roots (none)", r["error"]["message"])
        r = self.handle("t-extra", {"action": "file", "path": path}, workspace_path=None,
                        workspaces=(), extra_roots=(self.ws,))
        self.assertEqual(r["status"], "completed", r)


class UriParsingTest(unittest.TestCase):
    """Regression: http://, https://, ssh:// URIs in prose must never be parsed as Windows drive paths."""

    def setUp(self):
        self.ws = mkdtemp()
        self.x = Exchange(self.ws)

    def tearDown(self):
        self.x.cleanup()
        shutil.rmtree(self.ws, ignore_errors=True)

    def test_extract_paths_ignores_uris(self):
        for uri in (
            "https://example.com/api/v1/data.json",
            "http://127.0.0.1:7891/v1/health",
            "ssh://git@github.com/org/repo.git/README.md",
            "ftp://files.example.org/pub/archive.txt",
        ):
            self.assertEqual(we.extract_paths(f"请读取 {uri} 的内容"), [], uri)
        self.assertEqual(
            we.extract_paths("检查 https://example.com/foo/bar.py 后再读 local.txt"),
            ["local.txt"],
        )

    def test_urls_in_instruction_do_not_trigger_path_outside_workspace(self):
        for idx, uri in enumerate((
            "https://example.com/docs/readme.md",
            "http://127.0.0.1:8080/status.json",
            "ssh://git@github.com/org/repo.git",
        )):
            tid = f"t-uri-{idx}"
            self.x.task(tid, f"请查看 {uri} 的内容并回报 sha256")
            r = self.x.result(tid, "failed")
            self.assertNotEqual(r["error"]["code"], "PATH_OUTSIDE_WORKSPACE", (uri, r))
            self.assertEqual(r["error"]["code"], "UNSUPPORTED_TASK", (uri, r))

    def test_instruction_with_url_and_local_file_reads_the_local_file(self):
        path = os.path.join(self.ws, "local.txt")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("ok\n")
        self.x.task("t-uri-local", "参考 https://example.com/spec.md，读取 local.txt 的 sha256")
        r = self.x.result("t-uri-local")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("local.txt", r["summary"])


if __name__ == "__main__":
    unittest.main(verbosity=2)


class RootLockTest(unittest.TestCase):
    """--root: the single-instance lock sits in the exchange folder, where agent_client.py looks."""

    def test_root_mode_lock_is_in_the_exchange(self):
        import argparse
        root = tempfile.mkdtemp(prefix="dsh-exroot-")
        self.addCleanup(shutil.rmtree, root, True)
        files = we.resolve_root(argparse.Namespace(root=root, agent=None), os.path.join(root, "worker"))
        self.assertEqual(files["executor_lock"], os.path.join(root, ".executor.lock"))
        lock = we.InstanceLock(files["executor_lock"])
        self.assertTrue(lock.acquire())
        self.addCleanup(lock.release)
        sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        import agent_client as ac
        alive, _pid, _detail = ac.executor_lock_status(os.path.join(root, ".executor.lock"))
        self.assertTrue(alive)


class ErrorClassificationTest(unittest.TestCase):
    """Error classification produces clean single-line summaries and keeps raw HTML out of result.json."""

    def test_classify_error_message_categories(self):
        cf = we.classify_error_message(
            "API_ERROR",
            "<!DOCTYPE html><html><head><title>520: Web server is returning an unknown error</title></head><body>Cloudflare</body></html>",
        )
        self.assertEqual(cf["category"], "upstream_5xx")
        self.assertEqual(cf["summary"], "模型网关 520（上游临时异常），可重试")
        self.assertTrue(cf["retryable"])
        self.assertTrue(cf["is_html"])

        rl = we.classify_error_message("HTTP", "429 Too Many Requests")
        self.assertEqual(rl["category"], "rate_limit")
        self.assertEqual(rl["summary"], "触发限流（429），稍后可重试")
        self.assertTrue(rl["retryable"])

        au = we.classify_error_message("AUTH", "401 Unauthorized: invalid api key")
        self.assertEqual(au["category"], "auth")
        self.assertEqual(au["summary"], "鉴权失败（需检查令牌或登录状态）")
        self.assertFalse(au["retryable"])

        to = we.classify_error_message("EXEC_TIMEOUT", "command killed after 60s")
        self.assertEqual(to["category"], "timeout")
        self.assertEqual(to["summary"], "执行超时，可重试或调大时限")
        self.assertTrue(to["retryable"])

        ws = we.classify_error_message("WORKSPACE_NOT_SPECIFIED", "no workspace")
        self.assertEqual(ws["category"], "workspace")
        self.assertEqual(ws["summary"], "工作区未配置或路径不存在")
        self.assertFalse(ws["retryable"])

        plain = we.classify_error_message("EXIT_CODE", "pytest failed on test_foo")
        self.assertEqual(plain["category"], "unknown")
        self.assertEqual(plain["summary"], "EXIT_CODE: pytest failed on test_foo")

    def test_finish_failed_with_raw_html_writes_summary_and_saves_output_txt(self):
        ws = mkdtemp()
        ex = Exchange(ws)
        self.addCleanup(ex.cleanup)
        self.addCleanup(shutil.rmtree, ws, True)
        raw_html = "<!DOCTYPE html><html><head><title>520: Web server is returning an unknown error</title></head><body>CF Ray 999</body></html>"
        ex.ex.finish_failed("t-html", "UPSTREAM_ERROR", raw_html, time.time())
        r = ex.result("t-html", "failed")
        self.assertEqual(r["error"]["summary"], "模型网关 520（上游临时异常），可重试")
        self.assertNotIn("<!DOCTYPE", r["error"]["message"])
        self.assertNotIn("<!DOCTYPE", r["summary"])
        raw_saved = ex.read_file("t-html", "output.txt", "failed")
        self.assertIn("CF Ray 999", raw_saved)


class GitSafetyRulesTest(unittest.TestCase):
    """Fine-grained git DENY rules allow safe workflows while blocking destructive operations."""

    def test_destructive_git_commands_are_denied(self):
        denied = (
            "git push --force origin main",
            "git push -f origin feature/x",
            "git push --force-with-lease origin feat",
            "git push --mirror origin",
            "git push --delete origin feat",
            "git push -d origin feat",
            "git push origin :feat",
            "git push origin +main",
            "git -C repo push --force origin main",
            "git reset --hard HEAD~1",
            "git reset --hard",
            "git clean -fd",
            "git clean -f",
            "git clean --force",
            "git checkout -- README.md",
            "git checkout .",
            "git restore .",
            "git rebase main",
            "git filter-branch --tree-filter 'rm -f a' HEAD",
            "git filter-repo --path foo",
            "git branch -D old-branch",
            "git gc --prune=now",
            "git prune",
        )
        for cmd in denied:
            with self.assertRaises(we.Refused, msg=f"expected COMMAND_DENIED for: {cmd}") as cm:
                we.check_denied(cmd)
            self.assertEqual(cm.exception.code, "COMMAND_DENIED", cmd)

    def test_safe_git_commands_are_allowed(self):
        allowed = (
            "git status",
            "git add .",
            "git add src/app.py",
            'git commit -m "feat: allow normal push --force text in commit message"',
            "git push origin feature/safe-branch",
            "git push -u origin feature/safe-branch",
            "git push origin main",
            "git fetch origin",
            "git pull --ff-only",
            "git switch -c feature/new-ui",
            "git checkout feature/existing",
            "git merge --no-ff feature/x",
            "git stash push -m wip",
            "git tag v1.2.3",
            "git branch -d merged-branch",
            "git clean -n",
            "git reset --soft HEAD~1",
        )
        for cmd in allowed:
            we.check_denied(cmd)

    def test_safe_child_env_preserves_git_ssh_and_blocks_dsh(self):
        saved = {}
        injected = {
            "SSH_AUTH_SOCK": "/tmp/ssh-agent.sock",
            "SSH_AGENT_PID": "4242",
            "GIT_SSH": "/usr/bin/ssh",
            "GIT_SSH_COMMAND": "ssh -o BatchMode=yes",
            "HOME": "/home/tester",
            "DSH_SECRET_TEST": "must-not-leak",
        }
        for k, v in injected.items():
            saved[k] = os.environ.get(k)
            os.environ[k] = v
        try:
            env = we.safe_child_env({"TASK_INPUTS_DIR": "/tmp/inputs", "DSH_EXTRA_BLOCK": "nope"})
            for k in ("SSH_AUTH_SOCK", "SSH_AGENT_PID", "GIT_SSH", "GIT_SSH_COMMAND", "HOME"):
                self.assertEqual(env.get(k), injected[k], k)
            self.assertEqual(env.get("GIT_TERMINAL_PROMPT"), "0")
            self.assertEqual(env.get("SSH_ASKPASS_REQUIRE"), "never")
            self.assertEqual(env.get("TASK_INPUTS_DIR"), "/tmp/inputs")
            self.assertFalse(any(k.upper().startswith("DSH_") for k in env))
        finally:
            for k, old in saved.items():
                if old is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = old


class TaskInputsTest(unittest.TestCase):
    """Delivered attachments in working/<task_id>/ work across file, script, and run actions."""

    def setUp(self):
        self.ws = mkdtemp()
        self.x = Exchange(self.ws)

    def tearDown(self):
        self.x.cleanup()
        shutil.rmtree(self.ws, ignore_errors=True)

    def test_task_input_files_and_resolve_security(self):
        work = os.path.join(self.x.root, "working", "t-sec")
        os.makedirs(work, exist_ok=True)
        for name in ("task.json", "claim.json", "ABORTED.json", ".executor-start.json",
                     "progress.jsonl", "session.jsonl", ".hidden", "temp.tmp", "spec.md", "agent.token"):
            with open(os.path.join(work, name), "w", encoding="utf-8") as f:
                f.write("data\n")
        self.assertEqual(self.x.ex.task_input_files("t-sec"), ["agent.token", "spec.md"])
        self.assertEqual(self.x.ex.resolve_task_input("t-sec", "spec.md"), os.path.abspath(os.path.join(work, "spec.md")))
        self.assertIsNone(self.x.ex.resolve_task_input("t-sec", "task.json"))
        self.assertIsNone(self.x.ex.resolve_task_input("t-sec", "missing.txt"))
        for bad in ("../other.txt", "/etc/passwd", "C:\\Windows\\win.ini"):
            with self.assertRaises(we.Refused) as cm:
                self.x.ex.resolve_task_input("t-sec", bad)
            self.assertEqual(cm.exception.code, "PATH_OUTSIDE_WORKSPACE", bad)
        with self.assertRaises(we.Refused) as cm:
            self.x.ex.resolve_task_input("t-sec", "agent.token")
        self.assertEqual(cm.exception.code, "SECRET_FILE")

    def test_action_file_falls_back_to_task_input_attachment(self):
        body = "line-one\nline-two-from-input\nline-three\n"
        self.x.task(
            "t-file-inp",
            "读取附件 notes.txt 的 sha256 和第 2 行",
            inputs=[{"name": "notes.txt", "from_task": "t-file-inp"}],
            files={"notes.txt": body},
        )
        r = self.x.result("t-file-inp")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn(hashlib.sha256(body.encode()).hexdigest(), r["summary"])
        self.assertIn("line2: line-two-from-input", r["summary"])

    def test_action_script_auto_plans_and_runs_delivered_script_attachment(self):
        script_body = "import os\nprint('ran-from-attachment', os.path.basename(__file__))\n"
        self.x.task(
            "t-scr-inp",
            "请运行附件中的 probe_input.py 并回传 stdout",
            type="code",
            inputs=[{"name": "probe_input.py", "from_task": "t-scr-inp"}],
            files={"probe_input.py": script_body},
        )
        r = self.x.result("t-scr-inp")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("ran-from-attachment probe_input.py", r["summary"])
        materialized = os.path.join(self.ws, ".dsh-executor", "t-scr-inp", "probe_input.py")
        self.assertTrue(os.path.isfile(materialized))

    def test_action_script_empty_code_falls_back_to_filename_and_checks_deny(self):
        self.x.task(
            "t-scr-fallback",
            "run attached script",
            context={"executor": {"action": "script", "filename": "calc.py"}},
            inputs=[{"name": "calc.py"}],
            files={"calc.py": "print('calc', 6 * 7)\n"},
        )
        r = self.x.result("t-scr-fallback")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("calc 42", r["summary"])

        self.x.task(
            "t-scr-bad",
            "请运行 evil.py",
            inputs=[{"name": "evil.py"}],
            files={"evil.py": "import os\nos.system('git reset --hard')\n"},
        )
        r_bad = self.x.result("t-scr-bad", "failed")
        self.assertEqual(r_bad["error"]["code"], "COMMAND_DENIED")

    def test_action_run_materializes_inputs_and_injects_task_inputs_dir(self):
        py = we.python_exe()
        cmd = f'& "{py}" -c "import os, pathlib; d=os.environ[\'TASK_INPUTS_DIR\']; print(d); print((pathlib.Path(d)/\'payload.txt\').read_text().strip())"'
        if os.name != "nt":
            cmd = f'{py} -c "import os, pathlib; d=os.environ[\'TASK_INPUTS_DIR\']; print(d); print((pathlib.Path(d)/\'payload.txt\').read_text().strip())"'
        self.x.task(
            "t-run-inp",
            "run with input",
            context={"executor": {"action": "run", "cmd": cmd}},
            inputs=[{"name": "payload.txt"}],
            files={"payload.txt": "hello-attachment\n"},
        )
        r = self.x.result("t-run-inp")
        self.assertEqual(r["status"], "completed", r)
        self.assertIn("hello-attachment", r["summary"])
        expected_dir = os.path.join(self.ws, ".dsh-executor", "t-run-inp", "inputs")
        self.assertTrue(os.path.isfile(os.path.join(expected_dir, "payload.txt")))
        # workspace root must stay clean
        self.assertFalse(os.path.exists(os.path.join(self.ws, "payload.txt")))


class BridgeCoopAndAgentTest(unittest.TestCase):
    """Bridge lock cooperation (.dsh-bridge.lock) and headless agent backend execution."""

    def setUp(self):
        self.ws = mkdtemp()
        self.stub_dir = mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.ws, ignore_errors=True)
        shutil.rmtree(self.stub_dir, ignore_errors=True)

    def _write_stub(self, name, code):
        path = os.path.join(self.stub_dir, name)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(code)
        return path

    def test_bridge_lock_alive_supports_json_and_text_formats(self):
        ex = Exchange(self.ws)
        self.addCleanup(ex.cleanup)
        lock = os.path.join(ex.root, ".dsh-bridge.lock")
        self.assertFalse(we.bridge_lock_alive(ex.root))
        with open(lock, "w", encoding="utf-8") as f:
            json.dump({"pid": os.getpid(), "updated_at": we.now_iso()}, f)
        self.assertTrue(we.bridge_lock_alive(ex.root))
        # stale timestamp (> 120s)
        with open(lock, "w", encoding="utf-8") as f:
            json.dump({"pid": os.getpid(), "updated_at": "2020-01-01T00:00:00Z"}, f)
        self.assertFalse(we.bridge_lock_alive(ex.root))
        # plain text format "<pid> <iso>"
        with open(lock, "w", encoding="utf-8") as f:
            f.write(f"{os.getpid()} {we.now_iso()}\n")
        self.assertTrue(we.bridge_lock_alive(ex.root))
        # dead pid
        self.assertFalse(we.bridge_lock_alive(ex.root, pid_alive=lambda _p: False))

    def test_tick_defers_nl_and_delegate_tasks_when_bridge_lock_is_live(self):
        ex = Exchange(self.ws)
        self.addCleanup(ex.cleanup)
        with open(os.path.join(ex.root, ".dsh-bridge.lock"), "w", encoding="utf-8") as f:
            json.dump({"pid": os.getpid(), "updated_at": we.now_iso()}, f)
        with open(os.path.join(self.ws, "a.txt"), "w", encoding="utf-8") as f:
            f.write("hello\n")

        ex.task("t-nl", "帮我梳理整个模块的架构并提出重构方案", claim_and_handle=False)
        ex.task("t-del", "读取 a.txt 的 sha256", context={"delegate_to_dsh": True}, claim_and_handle=False)
        ex.task("t-file", "读取 a.txt 的 sha256", claim_and_handle=False)

        processed = ex.ex.tick()
        self.assertEqual(processed, 1)
        self.assertTrue(os.path.isdir(os.path.join(ex.root, "inbox", "t-nl")))
        self.assertTrue(os.path.isdir(os.path.join(ex.root, "inbox", "t-del")))
        self.assertEqual(ex.result("t-file")["status"], "completed")

    def test_action_agent_custom_backend_runs_nl_task_with_inputs_and_sanitised_env(self):
        stub = self._write_stub(
            "fake_agent.py",
            "import json, os, sys\n"
            "prompt_file = sys.argv[1]\n"
            "stdin_text = sys.stdin.read()\n"
            "file_text = open(prompt_file, encoding='utf-8').read()\n"
            "assert stdin_text == file_text\n"
            "leaked = [k for k in os.environ if k.upper().startswith(('DSH_HUB_', 'DSH_AGENT', 'DSH_WORKER', 'DSH_EXCHANGE', 'DSH_TOKEN', 'DSH_CONTROLLER'))]\n"
            "print('AGENT_OK')\n"
            "print('LEAKED=' + ','.join(leaked))\n"
            "print('KEEP_KEY=' + os.environ.get('TEST_LLM_KEY', ''))\n"
            "print('INPUTS_DIR=' + os.environ.get('TASK_INPUTS_DIR', ''))\n"
            "print('HAS_BOUNDARY=' + str('Role Boundary' in stdin_text))\n"
            "print('HAS_ATTACH=' + str('brief.md' in stdin_text))\n"
            "print('TOKEN=dsh' + 'a_secret1234567890abcd')\n",
        )
        cmd = f'"{we.python_exe()}" "{stub}" "{{prompt_file}}"'
        ex = Exchange(self.ws, agent_backend="custom", agent_cmd=cmd, agent_timeout=60)
        self.addCleanup(ex.cleanup)

        saved = {}
        injected = {
            "DSH_HUB_URL": "https://hub.example.com",
            "DSH_AGENT_TOKEN": "dsh" + "a_should_strip_123456",
            "DSH_WORKER_DIR": "/tmp/w",
            "DSH_EXCHANGE": "/tmp/ex",
            "DSH_TOKEN_SECRET": "nope",
            "DSH_CONTROLLER_TOKEN": "nope2",
            "TEST_LLM_KEY": "llm-ok-123",
        }
        for k, v in injected.items():
            saved[k] = os.environ.get(k)
            os.environ[k] = v
        try:
            ex.task(
                "t-agent-ok",
                "请帮我审查这个模块的边界情况并给出修改建议",
                title="代码审查",
                duties={"role": "coder", "can": ["改代码"], "cannot": ["执行命令或脚本"]},
                inputs=[{"name": "brief.md"}],
                files={"brief.md": "# brief\n"},
            )
        finally:
            for k, old in saved.items():
                if old is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = old

        r = ex.result("t-agent-ok")
        self.assertEqual(r["status"], "completed", r)
        self.assertEqual(r["executor"]["action"], "agent")
        self.assertIn("AGENT_OK", r["summary"])
        self.assertIn("LEAKED=\n", r["summary"] + "\n")
        self.assertIn("KEEP_KEY=llm-ok-123", r["summary"])
        self.assertIn("HAS_BOUNDARY=True", r["summary"])
        self.assertIn("HAS_ATTACH=True", r["summary"])
        self.assertNotIn("secret1234567890abcd", r["summary"])
        self.assertIn("***[redacted]", r["summary"])
        self.assertIn("AGENT_OK", ex.read_file("t-agent-ok", "summary.md"))

    def test_action_agent_failure_classifies_error_and_saves_html(self):
        stub = self._write_stub(
            "fail_agent.py",
            "import sys\n"
            "sys.stderr.write('<!DOCTYPE html><html><title>520: Web server is returning an unknown error</title><body>Cloudflare</body></html>')\n"
            "sys.exit(1)\n",
        )
        cmd = f'"{we.python_exe()}" "{stub}"'
        ex = Exchange(self.ws, agent_backend="custom", agent_cmd=cmd, agent_timeout=60)
        self.addCleanup(ex.cleanup)
        ex.task("t-agent-fail", "请总结当前代码库的测试覆盖率")
        r = ex.result("t-agent-fail", "failed")
        self.assertEqual(r["status"], "failed")
        self.assertEqual(r["error"]["code"], "AGENT_EXIT_CODE")
        self.assertTrue(r["error"]["retryable"])
        self.assertEqual(r["error"]["summary"], "模型网关 520（上游临时异常），可重试")
        self.assertIn("Cloudflare", ex.read_file("t-agent-fail", "output.txt", "failed"))

    def test_auto_backend_without_any_cli_fails_with_unsupported_task(self):
        from unittest import mock
        ex = Exchange(self.ws, agent_backend="auto")
        self.addCleanup(ex.cleanup)
        with mock.patch("shutil.which", return_value=None):
            ex.task("t-no-cli", "帮我分析整个项目的瓶颈")
        r = ex.result("t-no-cli", "failed")
        self.assertEqual(r["error"]["code"], "UNSUPPORTED_TASK")

    def test_dsh_headless_model_patch_extraction(self):
        fake_home = mkdtemp()
        self.addCleanup(shutil.rmtree, fake_home, True)
        web_dir = os.path.join(fake_home, "profiles", "web")
        os.makedirs(web_dir, exist_ok=True)
        with open(os.path.join(web_dir, "cordis.patch.yml"), "w", encoding="utf-8") as f:
            f.write(
                "- id: ui-settings-general\n"
                "  config:\n"
                "    theme: dark\n\n"
                "- id: llm-pi-ai\n"
                "  name: '@deepseek-ai/dsh-llm-pi-ai'\n"
                "  config:\n"
                "    providers:\n"
                "      demo:\n"
                "        api: openai-completions\n\n"
                "- id: agent-default-model\n"
                "  config:\n"
                "    model: deepseek-v4\n\n"
                "- id: mcp-manager\n"
                "  config:\n"
                "    servers: {}\n"
            )
        patch_path = we.prepare_dsh_headless_patch(fake_home, dsh_profile="web")
        self.assertIsNotNone(patch_path)
        try:
            with open(patch_path, encoding="utf-8") as f:
                content = f.read()
            self.assertIn("id: llm-pi-ai", content)
            self.assertIn("id: agent-default-model", content)
            self.assertNotIn("ui-settings-general", content)
            self.assertNotIn("mcp-manager", content)
        finally:
            if patch_path and os.path.exists(patch_path):
                os.remove(patch_path)

        # When headless already configures llm-pi-ai, no temp patch is generated
        hl_dir = os.path.join(fake_home, "profiles", "headless")
        os.makedirs(hl_dir, exist_ok=True)
        with open(os.path.join(hl_dir, "cordis.patch.yml"), "w", encoding="utf-8") as f:
            f.write("- id: llm-pi-ai\n  config: {}\n")
        self.assertIsNone(we.prepare_dsh_headless_patch(fake_home, dsh_profile="web"))
