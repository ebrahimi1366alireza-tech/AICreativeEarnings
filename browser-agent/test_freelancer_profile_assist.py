import importlib.util
from pathlib import Path
import unittest

SCRIPT = Path(__file__).with_name("freelancer-profile-assist.py")
spec = importlib.util.spec_from_file_location("freelancer_profile_assist", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class FreelancerProfileAssistTests(unittest.TestCase):
    def test_accepts_freelancer_domains_only(self):
        self.assertTrue(module.is_freelancer_url("https://www.freelancer.com/u/edit"))
        self.assertTrue(module.is_freelancer_url("https://support.freelancer.com/"))
        self.assertFalse(module.is_freelancer_url("https://freelancer.com.example.org/"))
        self.assertFalse(module.is_freelancer_url("https://example.com/"))

    def test_classifies_explicit_headline_summary_and_skill_search_fields(self):
        self.assertEqual(module.classify_field({"label": "Professional Headline"}), "headline")
        self.assertEqual(module.classify_field({"placeholder": "About Me"}), "summary")
        self.assertEqual(module.classify_field({"placeholder": "Search skills"}), "skills")
        self.assertEqual(module.classify_field({"aria": "Add skill"}), "skills")
        self.assertIsNone(module.classify_field({"label": "Password"}))
        self.assertIsNone(module.classify_field({"label": "Skills"}))
        self.assertIsNone(module.classify_field({"label": "Location"}))


if __name__ == "__main__":
    unittest.main()
