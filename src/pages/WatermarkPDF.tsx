import ConversionTool from "./ConversionTool";

const WatermarkPDF = () => {
  return (
    <ConversionTool
      title="Watermark PDF"
      description="Add text or image watermarks to your PDF"
      inputFormat="pdf"
      outputFormat="PDF"
    />
  );
};

export default WatermarkPDF;

