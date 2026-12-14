"""Run with AR_TEST_PWSH=/path/to/pwsh python3 deploy-windows/test-update.py.

Uses real PowerShell with a fake Docker executable; never touches a real DB.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class StartupTests(unittest.TestCase):
    def test_database_start_is_noninteractive_and_failure_stops_web(self):
        script = (Path(__file__).resolve().parent / "start-system.bat").read_text()
        command = "call npx.cmd --yes supabase start"
        self.assertIn(command, script)
        after = script[script.index(command):]
        self.assertLess(after.index("if errorlevel 1 ("), after.index('start "AR-SYSTEM WEB"'))
        self.assertLess(after.index("exit /b 1"), after.index('start "AR-SYSTEM WEB"'))
        self.assertNotIn("pause", script.lower())

    def test_both_web_launches_execute_without_profile_or_prompt(self):
        source = Path(__file__).resolve().parent
        pwsh = os.environ.get("AR_TEST_PWSH", "pwsh")
        for name in ("start-system.bat", "update-system.bat"):
            with self.subTest(name=name), tempfile.TemporaryDirectory() as temp:
                root = Path(temp)
                (root / ".env").write_text("VITE_SUPABASE_URL=http://local-test\n"
                                           "VITE_SUPABASE_PUBLISHABLE_KEY=test-only\n")
                script = (source / name).read_text()
                launch = next(line for line in script.splitlines()
                              if line.startswith('start "AR-SYSTEM WEB"'))
                for flag in ("-NoProfile", "-NonInteractive", "-ExecutionPolicy Bypass"):
                    self.assertIn(flag, launch)
                self.assertIn("npm.cmd run dev", launch)
                command = launch.split('-Command "', 1)[1][:-1]
                command = command.replace("%APP_DIR%", temp).replace("%LOCAL_URL%", "http://local-test")
                command = command.replace("%LOCAL_KEY%", "test-only")
                npm = root / "npm.cmd"
                npm.write_text("#!/usr/bin/env python3\nimport os, sys\n"
                               "assert sys.argv[1:] == ['run', 'dev', '--', '--port', '3001', '--host', '--strictPort']\n"
                               "assert os.environ['SUPABASE_URL'] == 'http://local-test'\n"
                               "assert os.environ['SUPABASE_PUBLISHABLE_KEY'] == 'test-only'\n"
                               "print('WEB_STARTED')\n")
                npm.chmod(0o755)
                result = subprocess.run([pwsh, "-NoProfile", "-NonInteractive", "-ExecutionPolicy",
                                         "Bypass", "-Command", command],
                                        env={**{key: value for key, value in os.environ.items()
                                                if key not in ("SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY",
                                                               "VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY")},
                                             "PATH": temp + os.pathsep + os.environ.get("PATH", "")},
                                        capture_output=True, text=True, timeout=30)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertIn("WEB_STARTED", result.stdout)

    def test_existing_startup_shortcut_keeps_same_target(self):
        script = (Path(__file__).resolve().parent / "install-autostart.bat").read_text()
        self.assertIn("set SRC=%~dp0start-system.bat", script)
        self.assertIn("-NoProfile -NonInteractive -ExecutionPolicy Bypass", script)


class HostUpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="ar-update-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / "host with spaces"
        self.root.mkdir()
        self.deploy = self.root / "deploy-windows"
        self.deploy.mkdir()
        source = Path(__file__).resolve().parent
        for name in ("update-local-database.ps1", "update-local-database.bat",
                     "install-compose-update.ps1", "update-vat-refund.sql",
                     "update-filing-billing-exemption.sql",
                     "update-filing-customer-profile.sql", "update-keep-staff-code.sql"):
            shutil.copyfile(source / name, self.deploy / name)
        migrations = self.root / "drizzle" / "migrations"
        migrations.mkdir(parents=True)
        for name in ("0064_payment_check_details.sql", "0065_statement_signature.sql"):
            shutil.copyfile(source.parent / "drizzle" / "migrations" / name, migrations / name)
        self.calls = self.root / "docker-calls.jsonl"
        self.sql = self.root / "upgrade.sql"
        bin_dir = self.root / "bin"
        bin_dir.mkdir()
        docker = bin_dir / "docker"
        docker.write_text("""#!/usr/bin/env python3
import json, os, sys
from pathlib import Path
args = sys.argv[1:]
with open(os.environ['AR_MOCK_CALLS'], 'a') as f:
    f.write(json.dumps(args) + '\\n')
mode = os.environ.get('AR_MOCK_MODE', 'success')
if args[0] == 'ps':
    if mode == 'offline': sys.exit(1)
    print('wrong_database' if mode == 'missing' else 'supabase_db_vqxjljihotvlvglbqvgp')
elif args[0] == 'exec':
    Path(os.environ['AR_MOCK_SQL']).write_text(sys.stdin.read())
    if mode == 'sql_error': sys.exit(3)
else:
    sys.exit(9)
""")
        docker.chmod(0o755)
        self.env = {**os.environ,
                    "PATH": str(bin_dir) + os.pathsep + os.environ.get("PATH", ""),
                    "AR_MOCK_CALLS": str(self.calls), "AR_MOCK_SQL": str(self.sql)}
        self.pwsh = os.environ.get("AR_TEST_PWSH", "pwsh")

    def run_script(self, name, *args, mode="success"):
        return subprocess.run(
            [self.pwsh, "-NoProfile", "-File", str(self.deploy / name), *args],
            env={**self.env, "AR_MOCK_MODE": mode}, capture_output=True, text=True,
            timeout=30)

    def docker_calls(self):
        return [json.loads(line) for line in self.calls.read_text().splitlines()]

    def test_refund_and_prior_upgrades_are_atomic_and_reload_on_every_run(self):
        for _ in range(2):
            result = self.run_script("update-local-database.ps1")
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        calls = self.docker_calls()
        upgrades = [args for args in calls if args[0] == "exec"]
        self.assertEqual(len(upgrades), 2)
        for args in upgrades:
            self.assertEqual(args[2:5], ["-e", "PGCLIENTENCODING=UTF8", "supabase_db_vqxjljihotvlvglbqvgp"])
            self.assertIn("ON_ERROR_STOP=1", args)
            self.assertIn("--single-transaction", args)
            self.assertEqual(args[-2:], ["-f", "-"])
        sql = self.sql.read_text()
        self.assertTrue(sql.isascii(), "upgrade SQL must be ASCII; use U&'' escapes for Chinese")
        self.assertNotRegex(sql, r"RAISE\s+EXCEPTION\s+U&'",
                            "PL/pgSQL RAISE needs a plain format string: RAISE EXCEPTION '%', U&'...'")
        self.assertIn("ADD COLUMN IF NOT EXISTS vat_refund", sql)
        self.assertIn("ADD COLUMN IF NOT EXISTS check_no", sql)
        self.assertIn("ADD COLUMN IF NOT EXISTS statement_name", sql)
        self.assertIn("ADD COLUMN IF NOT EXISTS billing_exempt", sql)
        self.assertIn("set_filing_billing_exempt", sql)
        self.assertLess(sql.index("ADD COLUMN IF NOT EXISTS billing_exempt"),
                        sql.index("NOTIFY pgrst, 'reload schema'"))
        self.assertLess(sql.index("ADD COLUMN IF NOT EXISTS vat_refund"),
                        sql.index("NOTIFY pgrst, 'reload schema'"))

    def test_database_error_returns_failure(self):
        result = self.run_script("update-local-database.ps1", mode="sql_error")
        self.assertEqual(result.returncode, 1)
        self.assertEqual(len(self.docker_calls()), 2)

    def test_missing_or_unavailable_database_never_runs_sql(self):
        for mode in ("missing", "offline"):
            result = self.run_script("update-local-database.ps1", mode=mode)
            self.assertEqual(result.returncode, 1)
        self.assertTrue(all(args[0] == "ps" for args in self.docker_calls()))
        self.assertFalse(self.sql.exists())

    def test_missing_upgrade_never_contacts_docker(self):
        (self.deploy / "update-vat-refund.sql").unlink()
        result = self.run_script("update-local-database.ps1")
        self.assertEqual(result.returncode, 1)
        self.assertFalse(self.calls.exists())

    def test_existing_scheduled_update_is_preserved_and_hook_precedes_rebuild(self):
        for compose in ("docker compose up -d --build ar-web",
                        "call docker-compose build ar-web"):
            with self.subTest(compose=compose):
                script = self.root / "update.bat"
                original = ("@echo off\r\ncd /d D:\\SYS\\AR-SYSTEM\r\n"
                            "git pull\r\n" + compose + "\r\nexit /b %errorlevel%\r\n").encode()
                script.write_bytes(original)
                local_env = self.root / ".env"
                local_env.write_bytes(b"LOCAL_SETTING=preserve-this\r\n")
                result = self.run_script("install-compose-update.ps1", "-UpdateScript", str(script))
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                updated = script.read_text()
                hook = 'call "%~dp0deploy-windows\\update-local-database.bat"'
                self.assertLess(updated.index("git pull"), updated.index(hook))
                self.assertLess(updated.index(hook), updated.index("if errorlevel 1 exit /b 1"))
                self.assertLess(updated.index("if errorlevel 1 exit /b 1"), updated.index(compose))
                backups = list(self.root.glob("update.bat.before-database-upgrade-*.bak"))
                self.assertTrue(any(path.read_bytes() == original for path in backups))
                before = script.read_bytes()
                second = self.run_script("install-compose-update.ps1", "-UpdateScript", str(script))
                self.assertEqual(second.returncode, 0)
                self.assertEqual(script.read_bytes(), before)
                self.assertEqual(local_env.read_bytes(), b"LOCAL_SETTING=preserve-this\r\n")

    def test_unrecognized_script_is_not_overwritten(self):
        script = self.root / "update.bat"
        original = b"@echo off\r\necho docker compose up --build\r\n"
        script.write_bytes(original)
        result = self.run_script("install-compose-update.ps1", "-UpdateScript", str(script))
        self.assertEqual(result.returncode, 1)
        self.assertEqual(script.read_bytes(), original)
        self.assertEqual(list(self.root.glob("*.bak")), [])



BOOTSTRAP = ("$s=[Console]::In.ReadToEnd(); try { Invoke-Expression $s; exit $global:ARExit } "
             "catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }")

STUBS = r"""
$global:T = @{ State = 'Ready'; Last = [datetime]'2000-01-01'; Result = 0; Runs = 0 }
function Get-ScheduledTask { param($TaskName, $ErrorAction)
  if ($TaskName -ne 'ARSystemUpdate') { return $null }
  [pscustomobject]@{ State = $global:T.State } }
function Get-ScheduledTaskInfo { param($TaskName)
  [pscustomobject]@{ LastRunTime = $global:T.Last; LastTaskResult = $global:T.Result } }
function Start-ScheduledTask { param($TaskName)
  $global:T.Runs++
  Add-Content -Path $env:AR_RUNS -Value 'run'
  if ($env:AR_TASK -eq 'stuck') { $global:T.State = 'Running'; return }
  if ($env:AR_TASK -eq 'pull') { git -C $env:AR_REPO_DIR pull --ff-only -q 2>&1 | Out-Null }
  $global:T.Last = Get-Date; $global:T.Result = 0 }
function Invoke-WebRequest { [pscustomobject]@{ StatusCode = 200 } }
"""


class RemoteRunTests(unittest.TestCase):
    """remote-update-run.ps1 must report success only when the host is on the newest code."""

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="ar-remote-")
        self.addCleanup(self.temp.cleanup)
        root = Path(self.temp.name)
        self.pwsh = os.environ.get("AR_TEST_PWSH", "pwsh")
        # Fake git keeps host state in a JSON file (no real repositories needed).
        self.host = root / "host"
        (self.host / ".git").mkdir(parents=True)
        self.state = root / "git-state.json"
        self.state.write_text(json.dumps({"head": "3cc0280", "origin": "b7fd032", "dirty": ""}))
        bin_dir = root / "bin"
        bin_dir.mkdir()
        fake = bin_dir / "git"
        fake.write_text("""#!/usr/bin/env python3
import json, os, sys
p = os.environ['AR_GIT_STATE']; st = json.load(open(p))
a = sys.argv[1:]
if a[:1] == ['-C']: a = a[2:]
def save(): json.dump(st, open(p, 'w'))
def ff():
    if st['dirty']:
        print('error: Your local changes to the following files would be overwritten by merge:', file=sys.stderr)
        print('\t' + st['dirty'], file=sys.stderr); sys.exit(1)
    st['head'] = st['origin']; save()
if a == ['rev-parse', '--abbrev-ref', 'HEAD']: print('main')
elif a[:2] == ['rev-parse', '--short']: print(st['origin'] if a[2].startswith('origin/') else st['head'])
elif a[:2] == ['log', '-1']:
    ref = st['origin'] if len(a) > 3 else st['head']; print(ref + ' version ' + ref)
elif a[0] == 'fetch': pass
elif a[0] in ('merge', 'pull'): ff()
elif a[0] == 'status': print(' M ' + st['dirty'] if st['dirty'] else '')
else: sys.exit(9)
""")
        fake.chmod(0o755)
        self.bin = bin_dir
        self.newest = "b7fd032"
        self.runs = root / "runs.txt"
        self.script = (Path(__file__).resolve().parent / "remote-update-run.ps1").read_text()

    def run_remote(self, task):
        env = {**os.environ, "AR_REPO_DIR": str(self.host), "AR_TASK": task, "AR_RUNS": str(self.runs),
               "AR_POLL_SECONDS": "0.1", "AR_WAIT_MINUTES": "0.05", "AR_GIT_STATE": str(self.state),
               "PATH": str(self.bin) + os.pathsep + os.environ.get("PATH", "")}
        return subprocess.run([self.pwsh, "-NoProfile", "-Command", BOOTSTRAP], input=STUBS + self.script,
                              env=env, capture_output=True, text=True, timeout=60)

    def host_head(self):
        return json.loads(self.state.read_text())["head"]

    def task_runs(self):
        return len(self.runs.read_text().splitlines()) if self.runs.exists() else 0

    def test_success_when_host_task_pulls_new_version(self):
        r = self.run_remote("pull")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.host_head(), self.newest)
        self.assertEqual(self.task_runs(), 1)

    def test_task_that_skips_download_is_caught_then_fixed_and_rebuilt(self):
        r = self.run_remote("nopull")
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(self.host_head(), self.newest)
        self.assertEqual(self.task_runs(), 2)

    def test_local_change_blocking_update_fails_and_names_file(self):
        self.state.write_text(json.dumps({"head": "3cc0280", "origin": "b7fd032", "dirty": "app.txt"}))
        r = self.run_remote("nopull")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("could not take the new version", r.stdout)
        self.assertIn("app.txt", r.stdout)
        self.assertNotIn("Host version after update", r.stdout)

    def test_stuck_task_fails_instead_of_reporting_complete(self):
        r = self.run_remote("stuck")
        self.assertEqual(r.returncode, 1, r.stdout)
        self.assertIn("still running", r.stdout)

if __name__ == "__main__":
    unittest.main(verbosity=2)