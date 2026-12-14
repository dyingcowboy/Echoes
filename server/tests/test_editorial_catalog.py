import unittest

from echoes import editorial


class CatalogText(unittest.TestCase):
    def test_file_notice_is_not_a_reading_passage(self):
        notice = "There may be more files related to this item."
        prose = "I enter the woods and hear the sound of solitude."
        self.assertEqual(editorial.passages(notice, "Walden"), [])
        self.assertEqual(editorial.passages(notice + "\n\n" + prose, "woods"), [prose])
