"""Private UNO bridge. The Go supervisor owns the process group and profile."""
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import uuid

import uno
from com.sun.star.beans import PropertyValue


def props(**values):
    result = []
    for name, value in values.items():
        prop = PropertyValue()
        prop.Name = name
        prop.Value = value
        result.append(prop)
    return tuple(result)


def connect():
    pipe = "pipe,name=pdfghar" + uuid.uuid4().hex
    profile = Path(os.environ["HOME"]) / "profile"
    office = subprocess.Popen([
        "soffice", "-env:UserInstallation=" + profile.as_uri(),
        "--headless", "--norestore", "--nodefault", "--nofirststartwizard",
        "--accept=" + pipe + ";urp;StarOffice.ComponentContext",
    ], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL)
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext(
        "com.sun.star.bridge.UnoUrlResolver", local)
    for _ in range(300):
        if office.poll() is not None:
            break
        try:
            ctx = resolver.resolve("uno:" + pipe + ";urp;StarOffice.ComponentContext")
            return ctx.ServiceManager.createInstanceWithContext(
                "com.sun.star.frame.Desktop", ctx)
        except Exception:
            time.sleep(0.05)
    raise RuntimeError("Office startup failed")


def convert(desktop, source, target):
    doc = desktop.loadComponentFromURL(Path(source).as_uri(), "_blank", 0, props(
        Hidden=True, ReadOnly=True, Silent=True, PickListEntry=False,
        MacroExecutionMode=uno.getConstantByName("com.sun.star.document.MacroExecMode.NEVER_EXECUTE"),
        UpdateDocMode=uno.getConstantByName("com.sun.star.document.UpdateDocMode.NO_UPDATE")))
    if doc is None:
        raise ValueError("Could not open document")
    try:
        export = "writer_pdf_Export"
        if doc.supportsService("com.sun.star.sheet.SpreadsheetDocument"):
            export = "calc_pdf_Export"
        elif doc.supportsService("com.sun.star.presentation.PresentationDocument"):
            export = "impress_pdf_Export"
        elif doc.supportsService("com.sun.star.text.WebDocument"):
            export = "writer_web_pdf_Export"
        doc.storeToURL(Path(target).as_uri(), props(FilterName=export, Overwrite=True))
    finally:
        doc.close(True)


if __name__ == "__main__":
    desktop = connect()
    print("ready", flush=True)
    for line in sys.stdin:
        convert(desktop, *json.loads(line))
        print("done", flush=True)
