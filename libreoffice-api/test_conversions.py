"""Integration checks run from the Python container against Go and Redis."""
import json
import os
import unittest
from io import BytesIO
from urllib.error import HTTPError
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

    def post(self, route, pdf=None, filename="sample.pdf", content_type="application/pdf", **fields):
        upload = FileStorage(BytesIO(self.pdf if pdf is None else pdf), filename=filename, content_type=content_type)
        boundary, body = encode_multipart(dict(file=upload, **fields))
        req = Request("http://libreoffice-api:3000/" + route, data=body, headers={
            "Content-Type": "multipart/form-data; boundary=" + boundary,
            "x-api-key": os.environ["SERVER_API_KEY"],
        })
        with urlopen(req, timeout=150) as response:
            return response.read(), response.headers

    def test_abandoned_artifacts(self):
        import tempfile
        import time
        import uuid
        from pathlib import Path
        from unittest.mock import patch
        import app

        with tempfile.TemporaryDirectory() as tmp, patch.object(app, "UPLOAD_DIR", tmp), patch.object(app, "OUTPUT_DIR", tmp):
            root = Path(tmp)
            active = app.start_job()
            active_file = root / (active + "_input.pdf")
            fresh_file = root / (str(uuid.uuid4()) + "_output.docx")
            unrelated = root / "unrelated.pdf"
            stale_file = root / (str(uuid.uuid4()) + "_output.xlsx")
            images = root / (str(uuid.uuid4()) + "abcdefgh")
            images.mkdir()
            (images / "page.png").touch()
            for item in [active_file, fresh_file, unrelated, stale_file]:
                item.touch()
            old = time.time() - 61
            for item in [active_file, unrelated, stale_file, images]:
                os.utime(item, (old, old))
            app.sweep_abandoned()
            self.assertTrue(all(item.exists() for item in [active_file, fresh_file, unrelated]))
            self.assertFalse(stale_file.exists() or images.exists())
            app.cleanup_files(active, active_file)
            self.assertFalse(active_file.exists())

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

    def test_repeated_ranges(self):
        ranges = [{"from": 2, "to": 2}] * 2
        body, _ = self.post("split-pdf", ranges=json.dumps(ranges))
        with ZipFile(BytesIO(body)) as archive:
            self.assertEqual(archive.namelist(), ["sample_pages_2-2.pdf", "sample_pages_2-2_2.pdf"])
            self.assertEqual(archive.read("sample_pages_2-2.pdf"), archive.read("sample_pages_2-2_2.pdf"))

    def test_single_split_and_ordered_merge(self):
        body, headers = self.post("split-pdf", ranges='[{"from":2,"to":3}]')
        self.assertEqual(headers["X-Original-Name"], "sample_pages_2-3.pdf")
        with fitz.open(stream=body, filetype="pdf") as pdf:
            self.assertEqual([p.get_text().strip() for p in pdf], ["Page 2", "Page 3"])
        ranges = [{"from": 3, "to": 3}, {"from": 1, "to": 2}, {"from": 3, "to": 3}]
        body, _ = self.post("split-pdf", ranges=json.dumps(ranges), mergeRanges="true")
        with fitz.open(stream=body, filetype="pdf") as pdf:
            self.assertEqual([p.get_text().strip() for p in pdf], ["Page 3", "Page 1", "Page 2", "Page 3"])

    def test_out_of_range_and_damaged_input(self):
        with fitz.open(stream=self.pdf, filetype="pdf") as doc:
            locked = doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw="owner", user_pw="test")
        for route, params in [
            ("split-pdf", {"ranges": '[{"from":2,"to":4}]'}),
            ("split-pdf", {"ranges": '[{"from":1,"to":1},{"from":4,"to":5}]', "mergeRanges":"true"}),
            ("convert/pdf-to-docx", {"pdf": b"%PDF-invalid"}),
            ("convert/pdf-to-docx", {"pdf": locked}),
            ("convert/pdf-to-xlsx", {"pdf": locked}),
            ("convert/pdf-to-pptx", {"pdf": locked}),
            ("compress-pdf", {"pdf": b"not a PDF"}),
        ]:
            with self.subTest(route=route, fields=list(params)):
                with self.assertRaises(HTTPError) as failure:
                    self.post(route, **params)
                self.assertEqual(failure.exception.code, 400)
                self.assertTrue(json.load(failure.exception)["error"])

    def test_pptx_mixed_page_orientations(self):
        with fitz.open() as pdf:
            pdf.new_page(width=500, height=900).insert_text((20, 40), "Portrait")
            pdf.new_page(width=900, height=500).insert_text((20, 40), "Landscape")
            body, _ = self.post("convert/pdf-to-pptx", pdf=pdf.tobytes())
        deck = Presentation(BytesIO(body))
        self.assertEqual(len(deck.slides), 2)
        for slide, ratio in zip(deck.slides, (5/9, 9/5)):
            shape = slide.shapes[0]
            self.assertAlmostEqual(shape.width / shape.height, ratio, places=3)
            self.assertLessEqual(shape.left + shape.width, deck.slide_width)
            self.assertLessEqual(shape.top + shape.height, deck.slide_height)

    def test_xlsx_table_and_cell_text(self):
        with fitz.open() as pdf:
            page = pdf.new_page()
            for x in [30, 130, 230]:
                page.draw_line((x, 30), (x, 110))
            for y in [30, 70, 110]:
                page.draw_line((30, y), (230, y))
            for x, y, text in [(40, 50, "Value"), (140, 50, "Amount"), (40, 90, "Item"), (140, 90, "=3+4")]:
                page.insert_text((x, y), text)
            body, _ = self.post("convert/pdf-to-xlsx", pdf=pdf.tobytes())
        sheet = load_workbook(BytesIO(body)).active
        self.assertEqual(sheet.title, "Page1_Table1")
        self.assertEqual(sheet["A1"].value, "Value")
        self.assertEqual(sheet["B2"].value, "=3+4")
        self.assertEqual(sheet["B2"].data_type, "s")

    def test_private_metrics_require_admin_session(self):
        req = Request("http://libreoffice-api:3000/admin/health", headers={"x-api-key": os.environ["SERVER_API_KEY"]})
        with self.assertRaises(HTTPError) as failure:
            urlopen(req, timeout=10)
        self.assertEqual(failure.exception.code, 401)

    def test_invalid_requests(self):
        for route, params in [
            ("compress-pdf", {"level": "invalid"}),
            ("compress-pdf", {"pdf": b""}),
            ("compress-pdf", {"content_type": "image/png"}),
            ("split-pdf", {"ranges": '[{"from":2,"to":1}]'}),
            ("convert/unsupported", {}),
        ]:
            with self.subTest(route=route, fields=list(params)):
                with self.assertRaises(HTTPError) as failure:
                    self.post(route, **params)
                self.assertEqual(failure.exception.code, 400)

    def test_blank_excel_input_and_literal_text(self):
        with fitz.open() as doc:
            page = doc.new_page()
            with self.assertRaises(HTTPError) as failure:
                self.post("convert/pdf-to-xlsx", pdf=doc.tobytes())
            self.assertEqual(failure.exception.code, 400)
            page.insert_text((50, 90), "=1+2")
            body, _ = self.post("convert/pdf-to-xlsx", pdf=doc.tobytes())
        cell = load_workbook(BytesIO(body)).active["A1"]
        self.assertEqual(cell.value, "=1+2")
        self.assertEqual(cell.data_type, "s")

    def test_mixed_text_table_and_literal_excel_values(self):
        from app import simple_rows, spreadsheet_cell
        with fitz.open() as doc:
            page = doc.new_page()
            page.insert_text((20, 40), "Simple")
            page.insert_text((20, 70), "=4+5")
            self.assertEqual(simple_rows(page), ["Simple", "=4+5"])
            page = doc.new_page()
            page.draw_line((10, 10), (250, 10))
            page.insert_text((20, 50), "Other")
            self.assertIsNone(simple_rows(page))
            body, _ = self.post("convert/pdf-to-xlsx", pdf=doc.tobytes())
        workbook = load_workbook(BytesIO(body))
        self.assertEqual(workbook.sheetnames, ["Page1_Text", "Page2_Text"])
        self.assertEqual(workbook.active["A2"].data_type, "s")
        self.assertEqual(workbook["Page2_Text"]["A1"].value, "Other")
        self.assertEqual(spreadsheet_cell(workbook.active, "one\x00two").value, "onetwo")

    def test_all_office_imports(self):
        from pathlib import Path
        for ext in ("doc", "docx", "xls", "xlsx", "ppt", "pptx", "html"):
            with self.subTest(ext=ext):
                name = "example." + ext
                source = b"<html><body>GharTest</body></html>" if ext == "html" else (Path("/tmp/fixtures") / name).read_bytes()
                body, headers = self.post("convert/" + ext + "-to-pdf", source, name, "application/octet-stream")
                self.assertEqual(headers["X-Original-Name"], "example.pdf")
                with fitz.open(stream=body, filetype="pdf") as doc:
                    self.assertIn("GharTest", "".join(page.get_text() for page in doc))

    def test_pdfa(self):
        body, _ = self.post("convert/pdf-to-pdfa")
        with fitz.open(stream=body, filetype="pdf") as pdf:
            self.assertEqual(len(pdf), 3)
            self.assertIn("pdfaid:part", pdf.get_xml_metadata())

    def test_other_compression_levels(self):
        for level in ("extreme", "less"):
            body, _ = self.post("compress-pdf", level=level)
            with fitz.open(stream=body, filetype="pdf") as pdf:
                self.assertEqual(len(pdf), 3)

    def test_compression(self):
        body, headers = self.post("compress-pdf")
        self.assertEqual(int(headers["X-Original-Size"]), len(self.pdf))
        self.assertEqual(int(headers["X-Compressed-Size"]), len(body))
        self.assertLessEqual(len(body), len(self.pdf))
        self.assertEqual(int(headers["X-Savings-Percent"]), round((1 - len(body) / len(self.pdf)) * 100))
        with fitz.open(stream=body, filetype="pdf") as pdf:
            self.assertEqual(len(pdf), 3)

    def test_docx_with_transparent_indexed_image(self):
        # Palette indices can have one component plus alpha. A channel-count
        # check alone would mistakenly treat this as plain grayscale.
        from PIL import Image
        with fitz.open() as doc:
            page = doc.new_page()
            pixels = bytes([0, 255, 1, 255, 0, 0, 1, 255]) * 1024
            pix = fitz.Pixmap(fitz.csGRAY, 64, 64, pixels, True)
            xref = page.insert_image(fitz.Rect(30, 30, 200, 200), pixmap=pix)
            doc.xref_set_key(xref, "ColorSpace", "[/Indexed /DeviceRGB 1 <FF00000000FF>]")
            page.insert_text((30, 250), "Selectable text")
            source = doc.tobytes()
        body, _ = self.post("convert/pdf-to-docx", pdf=source)
        with ZipFile(BytesIO(body)) as archive:
            images = [name for name in archive.namelist() if name.startswith("word/media/")]
            self.assertTrue(images)
            for name in images:
                with Image.open(BytesIO(archive.read(name))) as image:
                    image.verify()

    def test_docx_preserves_image_only_and_vector_pages(self):
        from docx import Document
        with fitz.open() as doc:
            for index in range(3):
                page = doc.new_page()
                page.draw_rect(fitz.Rect(10, 10, 110 + 20 * index, 110), fill=(1, 0, 0))
            body, _ = self.post("convert/pdf-to-docx", pdf=doc.tobytes())
        word = Document(BytesIO(body))
        self.assertEqual(len(word.sections), 3)
        self.assertEqual(len(word.inline_shapes), 3)

    def test_docx_with_indirect_cmyk_image(self):
        # Exercise the installed Python service's image path without depending
        # on any client document or embedded ICC profile.
        from app import ImagesExtractor
        with fitz.open() as doc:
            page = doc.new_page()
            image = fitz.Pixmap(fitz.csCMYK, 8, 8, bytes([0, 255, 0, 0]) * 64, False)
            page.insert_image(fitz.Rect(10, 10, 90, 90), pixmap=image)
            item = list(page.get_images()[0])
            item[5] = "ICCBased"
            recovered = ImagesExtractor._recover_pixmap(doc, item)
            self.assertEqual(recovered.colorspace.n, 3)
            self.assertTrue(recovered.tobytes().startswith(b"\x89PNG"))

    def test_failed_layout_preserves_pages(self):
        import app
        import tempfile
        from unittest.mock import patch
        from docx import Document
        with tempfile.TemporaryDirectory() as folder:
            target = os.path.join(folder, 'fallback.docx')
            with fitz.open(stream=self.pdf, filetype='pdf') as pdf:
                with patch.object(app, 'Converter', side_effect=app.ConversionException('layout')):
                    app.write_docx(pdf, target)
            self.assertEqual(len(Document(target).inline_shapes), 3)

    def test_office_exports(self):
        body, _ = self.post("convert/pdf-to-xlsx")
        workbook = load_workbook(BytesIO(body))
        self.assertEqual([sheet["A1"].value for sheet in workbook], ["Page 1", "Page 2", "Page 3"])
        body, _ = self.post("convert/pdf-to-pptx")
        slides = Presentation(BytesIO(body)).slides
        self.assertEqual(len(slides), 3)
        self.assertTrue(all(len(slide.shapes) == 1 for slide in slides))
        picture = slides[0].shapes[0]
        self.assertAlmostEqual(picture.width / picture.height, 595 / 842, places=2)
        body, _ = self.post("convert/pdf-to-docx")
        with ZipFile(BytesIO(body)) as archive:
            self.assertIn("word/document.xml", archive.namelist())


if __name__ == "__main__":
    unittest.main(verbosity=2)
