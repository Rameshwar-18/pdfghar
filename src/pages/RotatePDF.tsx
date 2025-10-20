import ConversionTool from "./ConversionTool";

const RotatePDF = () => {
  return (
    <ConversionTool
      title="Rotate PDF"
      description="Rotate PDF pages clockwise or counterclockwise"
      inputFormat="pdf"
      outputFormat="PDF"
    />
  );
};

export default RotatePDF;

