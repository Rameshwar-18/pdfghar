import json
import logging
import os
import re
import shutil
import threading
import time
import uuid
from contextlib import ExitStack
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import fitz
from flask import Flask, jsonify, request, send_file

try:
    from docx import Document
    from docx.shared import Pt
    from pdf2docx import Converter
    from pdf2docx.converter import ConversionException
    from pdf2docx.image.ImagesExtractor import ImagesExtractor
    PDF2DOCX_AVAILABLE = True
except ImportError:
    PDF2DOCX_AVAILABLE = False

try:
    import pdfplumber
    from openpyxl import Workbook
    from openpyxl.cell import WriteOnlyCell
    from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
    PDFPLUMBER_AVAILABLE = True
except ImportError:
    PDFPLUMBER_AVAILABLE = False

try:
    from pptx import Presentation
    from pptx.util import Inches
    PDF2PPTX_AVAILABLE = True
except ImportError:
    PDF2PPTX_AVAILABLE = False

if PDF2DOCX_AVAILABLE:
    # Indexed palettes can report one channel just like DeviceGray. MuPDF's
    # PNG encoder requires actual grayscale or RGB, even with an alpha mask.
    # Install once at startup so concurrent requests never swap handlers.
    _recover_image = ImagesExtractor._recover_pixmap

    def _recover_png_compatible_image(doc, item):
        pixmap = _recover_image(doc, item)
        space = pixmap.colorspace
        if space is not None and space.name not in ("DeviceGray", "DeviceRGB"):
            return fitz.Pixmap(fitz.csRGB, pixmap)
        return pixmap

    ImagesExtractor._recover_pixmap = staticmethod(_recover_png_compatible_image)


app = Flask(__name__)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

UPLOAD_DIR = '/tmp/python-uploads'
OUTPUT_DIR = '/tmp/python-outputs'
# Go enforces the 25 MiB file limit. Include room for multipart headers.
app.config['MAX_CONTENT_LENGTH'] = 26 * 1024 * 1024

# Create directories
os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(OUTPUT_DIR, exist_ok=True)


@app.route('/health', methods=['GET'])
def health():
    services = {
        'pdf2docx': PDF2DOCX_AVAILABLE,
        'pdfplumber': PDFPLUMBER_AVAILABLE,
        'pdf2pptx': PDF2PPTX_AVAILABLE
    }
    ready = all(services.values())
    return jsonify(status='ok' if ready else 'degraded', services=services), 200 if ready else 503


def spreadsheet_cell(sheet, text):
    # Preserve PDF content literally, including leading '=' and Excel error names.
    if not isinstance(text, str):
        return text
    cell = WriteOnlyCell(sheet, value=ILLEGAL_CHARACTERS_RE.sub('', text))
    cell.data_type = 's'
    return cell


ABANDONED_SECONDS = 60
_active = set()
_active_lock = threading.Lock()
_job_artifact = re.compile(
    r'([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})'
    r'(_input\.pdf|_output\.(?:docx|xlsx|pptx|pdf|zip)|[a-z0-9_]{8})'
)


def start_job():
    job_id = str(uuid.uuid4())
    with _active_lock:
        _active.add(job_id)
    return job_id


def sweep_abandoned():
    cutoff = time.time() - ABANDONED_SECONDS
    for base in (UPLOAD_DIR, OUTPUT_DIR):
        for artifact in Path(base).iterdir():
            match = _job_artifact.fullmatch(artifact.name)
            if not match:
                continue
            with _active_lock:
                if match[1] in _active:
                    continue
            try:
                if artifact.is_symlink() or artifact.stat().st_mtime > cutoff:
                    continue
                if artifact.is_dir() and len(match[2]) == 8:
                    # Also clean page images left by the previous PowerPoint worker.
                    shutil.rmtree(artifact)
                elif artifact.is_file():
                    artifact.unlink()
            except FileNotFoundError:
                pass
            except OSError:
                logger.warning("Failed to clean abandoned artifact", exc_info=True)


def cleanup_loop():
    while True:
        try:
            sweep_abandoned()
        except OSError:
            logger.warning("Failed to scan conversion directories", exc_info=True)
        time.sleep(1)


def cleanup_files(job_id, *paths):
    for path in paths:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError:
            logger.warning("Failed to clean up temporary conversion file", exc_info=True)
    with _active_lock:
        _active.discard(job_id)


class InvalidPDF(ValueError):
    """A validation failure with a message safe to return to the caller."""


def render_page(page, pixels_per_point, *, jpeg):
    # Limit peak allocation even for large-format posters or engineering plans.
    scale = min(pixels_per_point, 2400 / max(page.rect.width, page.rect.height))
    pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), colorspace=fitz.csRGB)
    data = pix.tobytes("jpeg", jpg_quality=92) if jpeg else pix.tobytes("png")
    return BytesIO(data)


def write_image_only_docx(pdf, output_path):
    """Preserve scanned pages and vector artwork that layout extraction can omit."""
    word = Document()
    for index, page in enumerate(pdf):
        section = word.add_section() if index else word.sections[0]
        # Word supports pages up to 22 inches. Preserve the aspect ratio.
        scale = min(1, 22 * 72 / max(page.rect.width, page.rect.height))
        width, height = page.rect.width * scale, page.rect.height * scale
        section.page_width, section.page_height = Pt(width), Pt(height)
        section.left_margin = section.right_margin = Pt(0)
        section.top_margin = section.bottom_margin = Pt(0)
        # Leave space for Word's paragraph and section marks to avoid overflow.
        if index:
            mark = word.paragraphs[-1].paragraph_format
            mark.space_before = mark.space_after = Pt(0)
            mark.line_spacing = Pt(1)
        paragraph = word.add_paragraph()
        layout = paragraph.paragraph_format
        layout.space_before = layout.space_after = Pt(0)
        layout.line_spacing = Pt(max(1, height - 3))
        image = render_page(page, 200 / 72, jpeg=bool(page.get_images()))
        fit = max(0.01, min((width - 1) / width, (height - 4) / height))
        paragraph.add_run().add_picture(image, width=Pt(width * fit), height=Pt(height * fit))
    word.save(output_path)


def write_docx(pdf, output_path):
    if not any(page.get_text().strip() for page in pdf):
        write_image_only_docx(pdf, output_path)
        return
    try:
        cv = Converter(pdf.name)
        try:
            cv.convert(output_path, ignore_page_error=False)
        finally:
            cv.close()
    except (ConversionException, ValueError, RuntimeError, IndexError, KeyError):
        logger.warning("Layout extraction failed, rendering Word pages instead")
        write_image_only_docx(pdf, output_path)


def simple_rows(page):
    """Return lines only for unambiguous, single-column text pages."""
    if page.rotation or any(item[0] != "fill-text" for item in page.get_bboxlog()):
        return None
    rows = []
    bottom = None
    for block in page.get_text("dict", flags=fitz.TEXTFLAGS_TEXT, sort=True)["blocks"]:
        for line in block["lines"]:
            if line["dir"] != (1.0, 0.0) or len(line["spans"]) != 1:
                return None
            span = line["spans"][0]
            if bottom is not None and span["bbox"][1] < bottom:
                return None
            bottom = span["bbox"][3]
            text = span["text"].strip()
            if not text.isascii() or "  " in text:
                return None
            if text:
                rows.append(text)
    return rows or None


def write_xlsx(source, output_path):
    wb = Workbook(write_only=True)
    with ExitStack() as stack:
        parser = None
        for page_num, source_page in enumerate(source, 1):
            lines = simple_rows(source_page)
            if lines is None:
                # Keep pdfplumber for ruled tables, complex layouts and non-Latin text.
                if parser is None:
                    parser = stack.enter_context(pdfplumber.open(source.name))
                page = parser.pages[page_num - 1]
                try:
                    tables = page.extract_tables()
                    if tables:
                        for table_num, table in enumerate(tables, 1):
                            ws = wb.create_sheet(title=f'Page{page_num}_Table{table_num}')
                            for row in table:
                                if row:
                                    ws.append([spreadsheet_cell(ws, value) for value in row])
                            ws.close()
                        continue
                    lines = [line.strip() for line in page.extract_text().splitlines() if line.strip()]
                finally:
                    page.close()
            if lines:
                ws = wb.create_sheet(title=f'Page{page_num}_Text')
                for line in lines:
                    ws.append([spreadsheet_cell(ws, line)])
                ws.close()
    if not wb.worksheets:
        raise InvalidPDF('No tables or text found in PDF')
    wb.save(output_path)


def write_pptx(pdf, output_path):
    """Render once per page, without a subprocess or an intermediate image directory."""
    prs = Presentation()
    first = pdf[0].rect
    ratio = max(0.1, min(10, first.width / first.height))
    prs.slide_width = Inches(10 * min(1, ratio))
    prs.slide_height = Inches(10 / max(1, ratio))
    for page in pdf:
        # PNG preserves crisp text. JPEG avoids huge embedded bitmaps for scans.
        scan = bool(page.get_images()) and not page.get_text().strip()
        image = render_page(page, (200 if scan else 150) / 72, jpeg=scan)
        width, height = page.rect.width, page.rect.height
        scale = min(prs.slide_width / width, prs.slide_height / height)
        w, h = round(width * scale), round(height * scale)
        slide = prs.slides.add_slide(prs.slide_layouts[6])
        slide.shapes.add_picture(image, (prs.slide_width - w) // 2,
                                 (prs.slide_height - h) // 2, width=w, height=h)
    prs.save(output_path)


def write_split(pdf, output_path, ranges, merge):
    # Validate every range against the actual PDF before creating any output.
    if any(type(a) is not int or type(b) is not int or not 1 <= a <= b <= len(pdf)
           for a, b in ranges):
        raise InvalidPDF('Page range outside the PDF')

    if merge:
        with fitz.open() as merged:
            for i, (start, end) in enumerate(ranges):
                merged.insert_pdf(pdf, from_page=start - 1, to_page=end - 1,
                                  final=int(i == len(ranges) - 1))
            merged.save(output_path)
        return

    # Go restores the display name and repeats compressed entries as needed.
    with ZipFile(output_path, 'w', compression=ZIP_DEFLATED, compresslevel=1) as archive:
        for start, end in dict.fromkeys(ranges):
            with fitz.open() as part:
                part.insert_pdf(pdf, from_page=start - 1, to_page=end - 1)
                archive.writestr(f'{start}-{end}.pdf', part.tobytes())


# The Go worker owns the queue. Serialize native PDF operations within this
# process as well, including when a previous HTTP caller disconnected.
_pdf_lock = threading.Lock()


def convert_upload(extension, writer):
    file = request.files.get('file')
    if not file or not file.filename:
        return jsonify(error='No file uploaded'), 400
    available = {"docx": PDF2DOCX_AVAILABLE, "pptx": PDF2PPTX_AVAILABLE, "xlsx": PDFPLUMBER_AVAILABLE}
    if not available.get(extension, True):
        return jsonify(error='Required conversion library unavailable'), 503
    job_id = start_job()
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.{extension}')
    try:
        file.save(input_path)
        with _pdf_lock:
            try:
                pdf = fitz.open(input_path)
            except (fitz.FileDataError, fitz.EmptyFileError):
                raise InvalidPDF('Cannot open this PDF. Check the file and try again.') from None
            with pdf:
                if pdf.needs_pass:
                    raise InvalidPDF('Unlock the password-protected PDF before converting it.')
                if not pdf.is_pdf or not len(pdf):
                    raise InvalidPDF('Upload a PDF with at least one page.')
                writer(pdf, output_path)
        if not os.path.isfile(output_path) or not os.path.getsize(output_path):
            raise RuntimeError('Empty conversion result')
        # Linux keeps the open response stream readable after unlinking.
        return send_file(output_path, as_attachment=True, download_name='document.' + extension)
    except InvalidPDF as error:
        return jsonify(error=str(error)), 400
    except Exception:
        logger.exception('[%s] %s conversion failed', job_id, extension)
        return jsonify(error='Conversion failed. Check the PDF and try again.'), 500
    finally:
        cleanup_files(job_id, input_path, output_path)


@app.post('/convert/pdf-to-docx')
def pdf_to_docx():
    return convert_upload('docx', write_docx)


@app.post('/convert/pdf-to-xlsx')
def pdf_to_xlsx():
    return convert_upload('xlsx', write_xlsx)


@app.post('/convert/pdf-to-pptx')
def pdf_to_pptx():
    return convert_upload('pptx', write_pptx)


@app.post('/split-pdf')
def split_pdf():
    try:
        requested = json.loads(request.form.get('ranges', '[]'))
        if not isinstance(requested, list) or not 1 <= len(requested) <= 5000:
            raise ValueError
        ranges = [(r['from'], r['to']) for r in requested]
    except (KeyError, TypeError, ValueError):
        return jsonify(error='Expected valid page ranges'), 400
    merge = request.form.get('mergeRanges') == 'true' or len(ranges) == 1
    return convert_upload('pdf' if merge else 'zip',
                          lambda pdf, out: write_split(pdf, out, ranges, merge))


if __name__ == '__main__':
    os.umask(0o077)
    threading.Thread(target=cleanup_loop, daemon=True).start()
    app.run(host='0.0.0.0', port=3001, debug=False)
