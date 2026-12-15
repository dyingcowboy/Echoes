"""Check the source checkout independently of GitHub and Vercel."""
import json
from pathlib import Path
import subprocess
import unittest


ROOT = Path(__file__).resolve().parents[2]


class RepositoryTests(unittest.TestCase):
    @unittest.skipUnless((ROOT / ".git").exists(), "需要 Git 工作树")
    def test_only_prototype_html_is_excluded(self):
        for path, expected in (
            ("prototype/index.html", "unset"),
            ("prototype/roam-reading/index.html", "unset"),
            ("releases/0.24/Echoes-Web-0.24.html", "unset"),
            ("web/index.html", "unspecified"),
            ("web/src/main.tsx", "unspecified"),
            ("server/echoes/api.py", "unspecified"),
        ):
            with self.subTest(path=path):
                result = subprocess.check_output(
                    ["git", "check-attr", "linguist-detectable", "--", path],
                    cwd=ROOT, text=True,
                )
                self.assertEqual(result.strip().rsplit(": ", 1)[-1], expected)

    def test_business_components_do_not_choose_deployments(self):
        for file in (ROOT / "web/src").rglob("*.ts*"):
            if file.name != "preview.ts":
                self.assertNotRegex(file.read_text(), r"invitedPreview|cloudTest|phase4|import\.meta\.env\.MODE|\.vercel\.app", str(file))

    def test_only_preview_package_allows_git_deployment(self):
        source = json.loads((ROOT / "vercel.json").read_text())
        preview = json.loads((ROOT / "deploy/phase2/vercel.json").read_text())
        self.assertIs(source.get("git", {}).get("deploymentEnabled"), False)
        self.assertEqual(preview["git"]["deploymentEnabled"], {
            "**": False,
            "codex/echoes-preview": True,
        })
