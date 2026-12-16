import ConversionTool from "./ConversionTool";

const WordToPDF = () => {
  return (
    <ConversionTool
      title="Word to PDF"
      description="Convert Word documents to PDF"
      inputFormat=".doc,.docx"
      outputFormat="PDF"
    />
  );
};

export default WordToPDF;
