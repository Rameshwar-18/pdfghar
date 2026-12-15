import ConversionTool from "./ConversionTool";

const PDFToWord = () => {
  return (
    <ConversionTool
      title="PDF to Word"
      description="Convert selectable PDF text into an editable Word document. Scanned pages may stay as images."
      inputFormat="pdf"
      outputFormat="DOCX"
    />
  );
};

export default PDFToWord;
