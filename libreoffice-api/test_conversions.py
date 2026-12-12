"""Integration checks run from the Python container against Node and Redis."""
import json
import os
import unittest
from io import BytesIO
from urllib.request import Request, urlopen
from zipfile import ZipFile

import fitz
from openpyxl import load_workbook
from pptx import Presentation
from werkzeug.datastructures import FileStorage
from werkzeug.test import encode_multipart


class ConversionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with fitz.open() as doc:
            for n in range(1, 4):
                doc.new_page().insert_text((50, 90), f"Page {n}")
            cls.pdf = doc.tobytes()

    def post(self, route, **fields):
        upload = FileStorage(BytesIO(self.pdf), filename="sample.pdf", content_type="application/pdf")
        boundary, body = encode_multipart(dict(file=upload, **fields))
        req = Request("http://libreoffice-api:3000/" + route, data=body, headers={
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "x-api-key": os.environ["API_KEY"],
        })
        with urlopen(req, timeout=150) as response:
            return response.read(), response.headers

    def test_extract_each_page(self):
        ranges = [{"from": n, "to": n} for n in range(1, 4)]
        body, headers = self.post("split-pdf", ranges=json.dumps(ranges))
        self.assertEqual(headers["X-Original-Name"], "sample_split.zip")
        with ZipFile(BytesIO(body)) as archive:
            self.assertEqual(len(archive.namelist()), 3)
            for n in range(1, 4):
                part = archive.read(f"sample_pages_{n}-{n}.pdf")
                with fitz.open(stream=part, filetype="pdf") as pdf:
                    self.assertEqual(len(pdf), 1)
                    self.assertIn(f"Page {n}", pdf[0].get_text())

    def test_custom_split_and_merge(self):
        ranges = [{"from": 1, "to": 1}, {"from": 3, "to": 3}]
        body, _ = self.post("split-pdf", ranges=json.dumps(ranges))
        with ZipFile(BytesIO(body)) as archive:
            self.assertEqual(archive.namelist(), ["sample_pages_1-1.pdf", "sample_pages_3-3.pdf"])
        body, _ = self.post("split-pdf", ranges=json.dumps(ranges), mergeRanges="true")
        with fitz.open(stream=body, filetype="pdf") as pdf:
            self.assertEqual([page.get_text().strip() for page in pdf], ["Page 1", "Page 3"])

    def test_compression(self):
        body, headers = self.post("compress-pdf")
        self.assertEqual(int(headers["X-Original-Size"]), len(self.pdf))
        self.assertEqual(int(headers["X-Compressed-Size"]), len(body))
        with fitz.open(stream=body, filetype="pdf") as pdf:
            self.assertEqual(len(pdf), 3)

    def test_office_exports(self):
        body, _ = self.post("convert/pdf-to-xlsx")
        workbook = load_workbook(BytesIO(body))
        self.assertEqual([sheet["A1"].value for sheet in workbook], ["Page 1", "Page 2", "Page 3"])
        body, _ = self.post("convert/pdf-to-pptx")
        slides = Presentation(BytesIO(body)).slides
        self.assertEqual(len(slides), 3)
        self.assertTrue(all(len(slide.shapes) == 1 for slide in slides))
        body, _ = self.post("convert/pdf-to-docx")
        with ZipFile(BytesIO(body)) as archive:
            self.assertIn("word/document.xml", archive.namelist())


if __name__ == "__main__":
    unittest.main(verbosity=2)
