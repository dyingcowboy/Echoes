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

    @unittest.skipUnless((ROOT / ".git").exists(), "需要 Git 工作树")
    def test_vercel_build_inputs(self):
        ignored = subprocess.check_output([
            "git", "ls-files", "-ci", "--exclude-from=.vercelignore", "--",
            "app.py", "pyproject.toml", "uv.lock", "deploy", "web/src", "web/public",
            "server/echoes", "prototype/press", "prototype/study-shelf/prints.jpg",
            "releases/0.24/Echoes-Web-0.24.html", "prototype/literary-intro/photos",
            "prototype/literary-intro/posters", "prototype/literary-intro/sketch",
        ], cwd=ROOT, text=True)
        self.assertEqual(ignored, "")

    def test_preview_only_commit_excludes_production_even_if_ignore_is_bypassed(self):
        config = json.loads((ROOT / "vercel.json").read_text())
        marker = "[preview-only] invitation"
        for mode, message, code in (("production", marker, 0), ("preview", marker, 1),
                                    ("production", "ordinary release", 1)):
            env = dict(VERCEL_ENV=mode, VERCEL_GIT_COMMIT_MESSAGE=message)
            result = subprocess.run(["sh", "-c", config["ignoreCommand"]], cwd=ROOT, env=env)
            self.assertEqual(result.returncode, code)
        for message, reason in ((marker, "Production excluded"), ("", "Missing Production commit message")):
            env = dict(VERCEL_ENV="production", VERCEL_GIT_COMMIT_REF="main",
                       VERCEL_GIT_COMMIT_MESSAGE=message, VERCEL_GIT_COMMIT_SHA="a"*40)
            result = subprocess.run(["bash", "deploy/phase4/vercel-build.sh"], cwd=ROOT, env=env,
                                    text=True, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(reason, result.stderr)

    def test_source_and_preview_deployment_targets(self):
        source = json.loads((ROOT / "vercel.json").read_text())
        preview = json.loads((ROOT / "deploy/phase2/vercel.json").read_text())
        self.assertEqual(source["git"]["deploymentEnabled"], {
            "**": False, "main": True, "codex/*": True,
        })
        self.assertIn("deploy/phase4/vercel-build.sh", source["buildCommand"])
        for name in ("uv.lock", "pyproject.toml"):
            self.assertEqual((ROOT / name).read_bytes(), (ROOT / "server" / name).read_bytes())
        self.assertEqual(preview["git"]["deploymentEnabled"], {
            "**": False,
            "codex/echoes-preview": True,
        })
