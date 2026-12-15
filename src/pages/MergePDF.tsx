import ConversionTool from "./ConversionTool";

const MergePDF = ({rotateFiles=false}:{rotateFiles?:boolean}) => {
  return (
    <ConversionTool
      rotateFiles={rotateFiles} title={rotateFiles ? "Rotate and Merge PDF" : "Merge PDF"}
      description={rotateFiles ? "Set a rotation for each PDF and move the files into order before combining them." : "Combine multiple PDF files into one document"}
      inputFormat="pdf"
      outputFormat="PDF"
      pdfOperation="merge"
      actionLabel={rotateFiles?"Rotate and merge":"Merge PDFs"}
    />
  );
};

export default MergePDF;

