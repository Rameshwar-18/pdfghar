from flask import Flask, request, send_file, jsonify
import os
import tempfile
import re
import shutil
import threading
import time
import uuid
from pathlib import Path
import logging

# PDF conversion libraries
try:
    import fitz
    from pdf2docx import Converter
    from pdf2docx.image.ImagesExtractor import ImagesExtractor
    PDF2DOCX_AVAILABLE = True
except ImportError:
    PDF2DOCX_AVAILABLE = False

try:
    import pdfplumber
    from openpyxl import Workbook
    from openpyxl.cell import WriteOnlyCell
    PDFPLUMBER_AVAILABLE = True
except ImportError:
    PDFPLUMBER_AVAILABLE = False

try:
    from pdf2image import convert_from_path
    from PIL import Image
    from pptx import Presentation
    from pptx.util import Inches
    PDF2PPTX_AVAILABLE = True
except ImportError:
    PDF2PPTX_AVAILABLE = False

if PDF2DOCX_AVAILABLE:
    # pdf2docx 0.5.8 checks the PDF color-space name for "CMYK". ICCBased
    # and indexed images can also decode to four channels, invalid for PNG.
    # Install once at startup so concurrent requests never swap handlers.
    _recover_image = ImagesExtractor._recover_pixmap

    def _recover_png_compatible_image(doc, item):
        pixmap = _recover_image(doc, item)
        if pixmap.colorspace and pixmap.colorspace.n > 3:
            return fitz.Pixmap(fitz.csRGB, pixmap)
        return pixmap

    ImagesExtractor._recover_pixmap = staticmethod(_recover_png_compatible_image)


app = Flask(__name__)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

UPLOAD_DIR = '/tmp/python-uploads'
OUTPUT_DIR = '/tmp/python-outputs'
# Node enforces the 25 MiB file limit. Include room for multipart headers.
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
    cell = WriteOnlyCell(sheet, value=text)
    cell.data_type = 's'
    return cell


ABANDONED_SECONDS = 60
_active = set()
_active_lock = threading.Lock()
_job_artifact = re.compile(
    r'([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})'
    r'(_input\.pdf|_output\.(?:docx|xlsx|pptx)|[a-z0-9_]{8})'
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
                    # TemporaryDirectory used for individual PPTX page images.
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


@app.route('/convert/pdf-to-docx', methods=['POST'])
def pdf_to_docx():
    """Convert PDF to DOCX using pdf2docx"""
    if not PDF2DOCX_AVAILABLE:
        return jsonify({'error': 'pdf2docx library not available'}), 500
    
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    job_id = start_job()
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.docx')
    
    try:
        # Save uploaded file
        file.save(input_path)
        logger.info(f'[{job_id}] Saved PDF: {input_path}, size: {os.path.getsize(input_path)} bytes')
        
        # Convert PDF to DOCX
        logger.info(f'[{job_id}] Starting PDF to DOCX conversion...')
        cv = Converter(input_path)
        try:
            cv.convert(output_path)
        finally:
            cv.close()
        
        if not os.path.exists(output_path):
            return jsonify({'error': 'Conversion produced no output file'}), 500
        
        logger.info(f'[{job_id}] Conversion successful: {output_path}, size: {os.path.getsize(output_path)} bytes')
        
        # Get original filename
        original_name = Path(file.filename).stem
        download_name = f'{original_name}.docx'
        
        return send_file(
            output_path,
            mimetype='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            as_attachment=True,
            download_name=download_name
        )
        
    except Exception as e:
        logger.error(f'[{job_id}] Conversion error: {str(e)}', exc_info=True)
        return jsonify({'error': 'Conversion failed. Check the PDF and try again.'}), 500
    finally:
        cleanup_files(job_id, input_path, output_path)

@app.route('/convert/pdf-to-xlsx', methods=['POST'])
def pdf_to_xlsx():
    """Convert PDF to XLSX by extracting tables using pdfplumber"""
    if not PDFPLUMBER_AVAILABLE:
        return jsonify({'error': 'pdfplumber library not available'}), 500
    
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    job_id = start_job()
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.xlsx')
    
    try:
        # Save uploaded file
        file.save(input_path)
        logger.info(f'[{job_id}] Saved PDF: {input_path}, size: {os.path.getsize(input_path)} bytes')
        
        # Extract tables from PDF
        logger.info(f'[{job_id}] Starting PDF to XLSX conversion (extracting tables)...')
        # Write rows incrementally instead of keeping a second copy of every cell.
        wb = Workbook(write_only=True)
        
        with pdfplumber.open(input_path) as pdf:
            for page_num, page in enumerate(pdf.pages, 1):
                tables = page.extract_tables()
                if tables:
                    for table_num, table in enumerate(tables, 1):
                        ws = wb.create_sheet(title=f'Page{page_num}_Table{table_num}')
                        for row in table:
                            if row:  # Skip empty rows
                                ws.append([spreadsheet_cell(ws, value) for value in row])
                        ws.close()
                else:
                    # If no tables, extract text as a single column
                    text = page.extract_text()
                    if text:
                        ws = wb.create_sheet(title=f'Page{page_num}_Text')
                        for line in text.split('\n'):
                            if line.strip():
                                ws.append([spreadsheet_cell(ws, line.strip())])
                        ws.close()
                page.flush_cache()
        
        if len(wb.worksheets) == 0:
            return jsonify({'error': 'No tables or text found in PDF'}), 400
        
        wb.save(output_path)
        
        if not os.path.exists(output_path):
            return jsonify({'error': 'Conversion produced no output file'}), 500
        
        logger.info(f'[{job_id}] Conversion successful: {output_path}, size: {os.path.getsize(output_path)} bytes')
        
        # Get original filename
        original_name = Path(file.filename).stem
        download_name = f'{original_name}.xlsx'
        
        return send_file(
            output_path,
            mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            as_attachment=True,
            download_name=download_name
        )
        
    except Exception as e:
        logger.error(f'[{job_id}] Conversion error: {str(e)}', exc_info=True)
        return jsonify({'error': 'Conversion failed. Check the PDF and try again.'}), 500
    finally:
        cleanup_files(job_id, input_path, output_path)

@app.route('/convert/pdf-to-pptx', methods=['POST'])
def pdf_to_pptx():
    """Convert PDF to PPTX - one slide per page using pdf2image + python-pptx"""
    if not PDF2PPTX_AVAILABLE:
        return jsonify({'error': 'Required libraries (pdf2image, python-pptx) not available'}), 500
    
    if 'file' not in request.files:
        return jsonify({'error': 'No file uploaded'}), 400
    
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'No file selected'}), 400
    
    job_id = start_job()
    input_path = os.path.join(UPLOAD_DIR, f'{job_id}_input.pdf')
    output_path = os.path.join(OUTPUT_DIR, f'{job_id}_output.pptx')
    
    try:
        # Save uploaded file
        file.save(input_path)
        logger.info(f'[{job_id}] Saved PDF: {input_path}, size: {os.path.getsize(input_path)} bytes')
        
        # Convert PDF pages to images, then to PPTX
        logger.info(f'[{job_id}] Starting PDF to PPTX conversion...')
        prs = Presentation()
        
        # Let Poppler write PNGs directly. Avoid decoding every page into RAM
        # and then re-encoding each bitmap with Pillow on the same CPU.
        with tempfile.TemporaryDirectory(dir=OUTPUT_DIR, prefix=job_id) as image_dir:
            images = convert_from_path(
                input_path, dpi=150, fmt='png', output_folder=image_dir,
                paths_only=True, thread_count=1, timeout=110,
            )
            if not images:
                return jsonify({'error': 'No pages found in PDF'}), 400
            # Slides share a single size. Fit mixed page orientations without stretching.
            with Image.open(images[0]) as first:
                ratio = max(0.1, min(10, first.width / first.height))
            prs.slide_width = Inches(10 * min(1, ratio))
            prs.slide_height = Inches(10 / max(1, ratio))
            for img_path in images:
                with Image.open(img_path) as image:
                    scale = min(prs.slide_width / image.width, prs.slide_height / image.height)
                    width, height = round(image.width * scale), round(image.height * scale)
                slide = prs.slides.add_slide(prs.slide_layouts[6])
                slide.shapes.add_picture(
                    img_path, (prs.slide_width - width) // 2, (prs.slide_height - height) // 2,
                    width=width, height=height,
                )
                os.remove(img_path)
        
        prs.save(output_path)
        
        if not os.path.exists(output_path):
            return jsonify({'error': 'Conversion produced no output file'}), 500
        
        logger.info(f'[{job_id}] Conversion successful: {output_path}, size: {os.path.getsize(output_path)} bytes')
        
        # Get original filename
        original_name = Path(file.filename).stem
        download_name = f'{original_name}.pptx'
        
        return send_file(
            output_path,
            mimetype='application/vnd.openxmlformats-officedocument.presentationml.presentation',
            as_attachment=True,
            download_name=download_name
        )
        
    except Exception as e:
        logger.error(f'[{job_id}] Conversion error: {str(e)}', exc_info=True)
        return jsonify({'error': 'Conversion failed. Check the PDF and try again.'}), 500
    finally:
        cleanup_files(job_id, input_path, output_path)

if __name__ == '__main__':
    os.umask(0o077)
    threading.Thread(target=cleanup_loop, daemon=True).start()
    app.run(host='0.0.0.0', port=3001, debug=False)

