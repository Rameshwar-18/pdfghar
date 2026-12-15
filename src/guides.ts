export const guides: Record<
  string,
  { title: string; description: string; tools: string[]; sections: string[][] }
> = {
  "combine-pdf-tables-excel": {
    title: "How to combine tables from multiple PDFs in Excel",
    description:
      "Prepare several PDF statements for a single Excel workbook. Match the columns, remove repeated headers and check that every amount survived the conversion.",
    tools: ["pdf-to-excel", "merge-pdf", "split-pdf", "rotate-and-merge-pdf"],
    sections: [
      [
        "Decide what belongs in one table",
        "For three monthly statements with the same columns, one sheet may be easiest to filter. If the first uses a single amount column and the other two separate debit and credit, convert them separately first. Simply stacking those rows can turn a payment into income.",
      ],
      [
        "Prepare a working copy",
        "Save the originals. Use Split PDF to extract only the pages with tables. Rotate sideways scans and put them in month order. If the tables share the same layout you can merge the pages into one PDF before conversion. Keep the result under the 25 MB upload limit.",
      ],
      [
        "Build a consistent worksheet",
        "Use PDF to Excel on the prepared PDF or on each statement separately. Open every resulting worksheet. Create a new sheet with a single header row and add a Source column for the month. Copy the data rows under matching headings. Leave out repeated headings, opening balances and subtotal lines when adding up individual transactions.",
      ],
      [
        "Check the numbers",
        "Compare row counts and totals for each month against its original. For instance, a printed 1,250.00 can import as text and disappear from a SUM formula. Keep identifiers such as 00127 formatted as text. For a scan, compare the extracted digits line by line before relying on them.",
      ],
    ],
  },
  "compress-pdf-200kb": {
    title: "How to compress a PDF to 200 KB for an application",
    description:
      "A portal can reject a file that looks like 200 KB on your phone. Check the exact byte count, trim unnecessary scans and keep the document readable.",
    tools: ["compress-pdf", "remove-pdf-pages", "jpg-to-pdf"],
    sections: [
      [
        "Check what the form counts",
        "Look at the instruction next to the upload field. A limit for each certificate is different from a limit for one combined PDF. If three documents share 200 KB, aim for roughly 60 KB each and leave space for the PDF structure. Give more of that budget to the page with small print.",
      ],
      [
        "Start with the source",
        "If you have the original Word file, export it directly. For a photo, crop out the desk and straighten the page before conversion. Remove blank backs only when the instructions allow it. Keep both sides of any document that has a stamp or handwritten note on the reverse.",
      ],
      [
        "Try a size goal",
        "Open Compress PDF and select your file. For ordinary scans, choose the KB option and try 195. PDF Ghar counts 1 KB as 1,000 bytes in target mode. A file of 195,000 bytes leaves room below both common interpretations of 200 KB. Target mode turns pages into images when compression is needed. Avoid it for digitally signed documents or forms that must stay interactive.",
      ],
      [
        "Verify before uploading",
        "Open the download, zoom in on the smallest digits and check every page. If a seal has broken lines, start again from the original with a tighter crop. If a readable copy cannot fit, ask the receiving office whether separate uploads are allowed.",
      ],
    ],
  },
  "resize-exam-signature": {
    title: "How to resize a signature for an exam form",
    description:
      "Match the pixel dimensions and file size in an exam notice without stretching your handwriting or cutting off a stroke.",
    tools: ["resize-signature", "passport-photo", "compress-image"],
    sections: [
      [
        "Read the three constraints",
        "Write down the accepted format, width by height in pixels and minimum and maximum KB. For example, a form might ask for a JPG measuring 140 × 60 pixels between 10 and 20 KB. These are example values. Use the current notice for your exam.",
      ],
      [
        "Make a clean source image",
        "Sign on plain paper using the ink specified in the notice. Photograph it in indirect daylight with the camera parallel to the paper. Crop close to the outer strokes while leaving a narrow white edge. A shadow across the paper wastes image data and makes light strokes harder to see.",
      ],
      [
        "Fit the box",
        "In Signature Resizer, choose the cropped image, set the width and height, then enter the maximum KB. White margins preserve the shape of your writing. If the signature looks tiny, crop the original more closely and try again. Changing the width alone can leave too much empty space.",
      ],
      [
        "Check the downloaded JPG",
        "View the file properties and compare the pixel dimensions and byte size with the notice. A maximum size setting does not enforce a minimum. If the file is below the minimum, use a clearer original or larger dimensions if permitted. Preview the upload on the form before submitting.",
      ],
    ],
  },
};
