import unittest

from scripts.ci_scope import classify, scope


class ScopeTests(unittest.TestCase):
    def test_levels(self):
        css = "web/src/reader.css"
        web = "web/src/reader.tsx"
        backend = "server/echoes/editorial.py"
        self.assertEqual(scope([css, "README.md"]), "visual")
        self.assertEqual(scope([css, web]), "web")
        self.assertEqual(scope([css, backend]), "backend")
        self.assertEqual(scope([web, backend]), "full")

    def test_high_risk_or_unknown(self):
        for path in ("server/echoes/schema.sql", "server/echoes/auth.py",
                     "web/src/login.tsx", ".github/workflows/ci.yml", "unknown"):
            self.assertEqual(scope(["web/src/style.css", path]), "full")
        for base in ("", "0" * 40):
            self.assertEqual(classify(base, "HEAD"), "full")
