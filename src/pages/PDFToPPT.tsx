import ConversionTool from "./ConversionTool";

const PDFToPPT = () => {
  return (
    <ConversionTool
      title="PDF to PowerPoint"
      description="Convert PDF to PowerPoint presentation"
      inputFormat=".pdf"
      outputFormat="PPTX"
    />
  );
};

export default PDFToPPT;
