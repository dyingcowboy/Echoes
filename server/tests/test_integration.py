from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class IntegrationTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-b", "main")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "commit.gpgsign", "false")
        script = Path("scripts/check-integration.sh")
        (self.root / "scripts").mkdir()
        shutil.copy(Path(__file__).resolve().parents[2] / script, self.root / script)
        self.git("add", "scripts")
        self.git("commit", "-m", "base")
        self.git("switch", "-c", "candidate")
        self.git("commit", "--allow-empty", "-m", "remote")
        self.git("update-ref", "refs/remotes/origin/main", "HEAD")
        self.git("switch", "main")
        self.git("commit", "--allow-empty", "-m", "local")

    def git(self, *args):
        return subprocess.check_output(["git", *args], cwd=self.root, stderr=subprocess.STDOUT)

    def check_candidate(self, expected):
        result = subprocess.run(["bash", "scripts/check-integration.sh", "--candidate"],
                                cwd=self.root, capture_output=True, text=True)
        self.assertEqual(result.returncode, expected, result.stdout + result.stderr)
        return result.stdout

    def test_inventory_includes_branches_without_worktrees(self):
        self.git("branch", "codex/offline", "candidate")
        output = subprocess.check_output(["bash", "scripts/check-integration.sh"],
                                         cwd=self.root, text=True)
        self.assertIn("codex/offline", output)

    def test_both_tips_and_clean_checkout_required(self):
        self.assertIn("缺少 origin/main", self.check_candidate(1))
        self.git("switch", "candidate")
        self.assertIn("缺少 main", self.check_candidate(1))
        self.git("merge", "--no-edit", "main")
        self.check_candidate(0)
        (self.root / "pending").touch()
        self.assertIn("未提交", self.check_candidate(1))

    def test_shared_router_prints_exact_review_range(self):
        self.git("switch", "candidate")
        self.git("merge", "--no-edit", "main")
        module = "server/echoes/superagent.py"
        (self.root / module).parent.mkdir(parents=True)
        (self.root / module).touch()
        self.git("add", module)
        self.git("commit", "-m", "agent")
        base = self.git("rev-parse", "origin/main").decode().strip()
        head = self.git("rev-parse", "HEAD").decode().strip()
        output = self.check_candidate(0)
        self.assertIn(f"基线 {base}，候选 {head}", output)
        self.assertIn(module, output)
