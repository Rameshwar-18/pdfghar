import ConversionTool from "./ConversionTool";

const ExcelToPDF = () => {
  return (
    <ConversionTool
      title="Excel to PDF"
      description="Convert Excel spreadsheets to PDF"
      inputFormat=".xls,.xlsx"
      outputFormat="PDF"
    />
  );
};

export default ExcelToPDF;
