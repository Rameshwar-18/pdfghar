import ConversionTool from "./ConversionTool";

const UnlockPDF = () => {
  return (
    <ConversionTool
      title="Unlock PDF"
      description="Use your password to save a flattened, unlocked copy on your device."
      inputFormat="pdf"
      outputFormat="PDF"
      pdfOperation="unlock"
      actionLabel="Unlock PDF"
    />
  );
};

export default UnlockPDF;

