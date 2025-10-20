import ConversionTool from "./ConversionTool";

const MergePDF = () => {
  return (
    <ConversionTool
      title="Merge PDF"
      description="Combine multiple PDF files into one document"
      inputFormat="pdf"
      outputFormat="PDF"
    />
  );
};

export default MergePDF;

