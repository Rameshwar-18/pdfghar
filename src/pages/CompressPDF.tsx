import ConversionTool from "./ConversionTool";

const CompressPDF = () => {
  return (
    <ConversionTool
      title="Compress PDF"
      description="Reduce PDF file size while maintaining quality"
      inputFormat="pdf"
      outputFormat="PDF"
    />
  );
};

export default CompressPDF;

