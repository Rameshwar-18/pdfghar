import ConversionTool from "./ConversionTool";

const SplitPDF = () => {
  return (
    <ConversionTool
      title="Split PDF"
      description="Split a PDF document into multiple files"
      inputFormat="pdf"
      outputFormat="PDF"
    />
  );
};

export default SplitPDF;

