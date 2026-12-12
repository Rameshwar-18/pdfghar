"""Make real Office files on the disposable CI runner, including binary formats."""
import os
from pathlib import Path
import tempfile

from office import connect, props

folder = Path("/tmp/fixtures")
folder.mkdir(mode=0o755)
os.environ["HOME"] = tempfile.mkdtemp()
desktop = connect()
try:
    for kind, formats in (
        ("swriter", {"doc": "MS Word 97", "docx": "Office Open XML Text"}),
        ("scalc", {"xls": "MS Excel 97", "xlsx": "Calc MS Excel 2007 XML"}),
        ("simpress", {"ppt": "MS PowerPoint 97", "pptx": "Impress MS PowerPoint 2007 XML"}),
    ):
        doc = desktop.loadComponentFromURL("private:factory/" + kind, "_blank", 0, props(Hidden=True))
        try:
            marker = "GharTest"
            if kind == "swriter":
                doc.Text.String = marker
            elif kind == "scalc":
                doc.Sheets.getByIndex(0).getCellByPosition(0, 0).String = marker
            else:
                import uno
                page = doc.DrawPages.getByIndex(0)
                shape = doc.createInstance("com.sun.star.drawing.TextShape")
                pos = uno.createUnoStruct("com.sun.star.awt.Point")
                pos.X, pos.Y = 3000, 3000
                shape.Position = pos
                dims = uno.createUnoStruct("com.sun.star.awt.Size")
                dims.Width, dims.Height = 13000, 3000
                shape.Size = dims
                page.add(shape)
                shape.String = marker
            for ext, name in formats.items():
                path = folder / ("example." + ext)
                doc.storeToURL(path.as_uri(), props(FilterName=name, Overwrite=True))
                path.chmod(0o644)
        finally:
            doc.close(True)
finally:
    desktop.terminate()
