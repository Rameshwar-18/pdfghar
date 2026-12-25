export const guides: Record<
  string,
  { title: string; description: string; tools: string[]; sections: string[][] }
> = {
  "scans-to-pdf": {
    title: "How to turn scanned documents into one PDF on your phone",
    description:
      "Make one PDF from JPG scans or phone photos. Check a faint stamp, keep pages in order and fit a file limit without making small print unreadable.",
    tools: ["jpg-to-pdf", "merge-pdf", "ocr-pdf"],
    sections: [
      [
        "Check what your scanner saved",
        "Open the file details on your phone. If your scanning app already saved one PDF with all the pages, skip straight to the checks below. For separate PDFs, use Merge PDF. For JPG or JPEG photos, use JPG to PDF. If you have a mix, convert just the photos first, then merge the PDFs in the required order.",
      ],
      [
        "Take a test photo of the hardest page",
        "Suppose your college wants a single PDF of an internship letter and a signed attendance sheet, up to 500 KB. Start with the sheet. Its faint stamp and handwritten dates are easier to lose than the large heading on the letter. Lay the sheet flat in even light, hold the camera parallel to it and tap the smallest writing to focus. Zoom in on the photo before you put the paper away.",
      ],
      [
        "Keep the edges and remove the desk",
        "Crop the background in your phone’s photo editor, leaving a narrow border around the paper. Check that the bottom of the signature and the full stamp are visible. If a shadow covers a date or the far edge looks much narrower than the near edge, retake the photo. Cropping cannot recover missing detail. Save upright copies as JPG or JPEG.",
      ],
      [
        "Put the letter first even if you photographed it last",
        "Open JPG to PDF and tap Select JPG files. Choose the letter, then tap + Add more files and choose the attendance sheet. Each image becomes one page. You can add up to 10 images per conversion, up to 50 MB each. For longer scans, make smaller batches and join them with Merge PDF.",
      ],
      [
        "Try the original quality first",
        "Leave Maximum KB for the PDF blank and tap Convert to PDF. Check the size of converted.pdf in your downloads. If it already fits the 500 KB limit, keep that copy. Otherwise, go back to the original photos and enter 500 in the size field. The limit applies to the whole PDF. A tight limit can blur small writing, so keep the originals until the upload is accepted.",
      ],
      [
        "Check the file you will actually submit",
        "Open the newest download. For this example, you should see two upright pages, the letter first and the attendance sheet second. Compare the dates and the faintest part of the stamp with the paper. If either is hard to read, retake that page in better light and rebuild the PDF. If the portal offers a preview, check it again there.",
      ],
      [
        "If you need searchable text",
        "A PDF made from photos contains images. Try searching for a distinctive printed word in your PDF viewer. If you need to copy printed English text, OCR PDF to Text creates a separate text file. Check the wording against the scan. If a portal specifically requires a searchable PDF, use a scanner that exports a PDF with a text layer and test the search again.",
      ],
    ],
  },
  "merge-pdfs-on-android": {
    title: "How to merge PDF files on Android in the right order",
    description:
      "Combine PDFs on your phone without installing an app. Follow a five-page example, fix a mix-up using page numbers and check the download before you send it.",
    tools: ["merge-pdf", "rotate-and-merge-pdf", "organize-pdf"],
    sections: [
      [
        "Work out where each document should start",
        "Suppose a college asks for one PDF containing a one-page application, a two-page marksheet and a two-page certificate, in that order. On your phone, jot down “1 application, 2 marksheet, 4 certificate” and a total of five pages. These starting positions help you spot a mix-up even if each document has its own printed page numbers.",
      ],
      [
        "Add the PDFs one at a time",
        "Save the three PDFs somewhere you can find them in your phone’s file picker. Open Merge PDF in your Android browser and tap Select PDF files. Pick the application first. Tap + Add more files to choose the marksheet, then repeat for the certificate. Adding one at a time lets you pick files from different folders and check the list after each choice.",
      ],
      [
        "Check the list before merging",
        "Read the filenames from top to bottom. If you added the wrong file last, tap the × beside it and add the correct one. For several files out of order, Rotate and Merge PDF has arrows to move whole documents. Leave upright files set to Original. A rotation applies to every page in that file.",
      ],
      [
        "Save and inspect the result",
        "Tap Merge PDFs. Look for merged.pdf in your browser’s downloads. Your phone may add a number to the filename if you have merged files before. Open the newest copy, count the pages and use the viewer’s page counter to visit pages 1, 2 and 4. Zoom in on the last page to check the certificate number and seal. Give the checked copy a distinctive name before choosing it on the college website.",
      ],
      [
        "Fix a five-page PDF without starting over",
        "If the certificate came before the marksheet, the marksheet is now on pages 4 and 5. Open the combined file in Organize PDF and enter 1,4,5,2,3 in New order. This keeps the application first and swaps the two pairs of pages. Use each page number exactly once. Save the corrected PDF and repeat the checks at pages 1, 2 and 4.",
      ],
      [
        "If the browser runs out of memory",
        "Merge PDF works in your browser and accepts 2 to 50 PDFs up to 50 MB each. A phone can run short of memory with several large scans even when each file fits. Keep the originals, close unused tabs and try smaller groups in the same order. Check the final file size against the upload limit because merging alone may leave it too large.",
      ],
    ],
  },
  "reduce-resume-pdf-size": {
    title: "How to reduce resume PDF size and keep text searchable",
    description:
      "Fit your resume under a job portal’s file limit. Find out what makes the PDF large, shrink it and check that recruiters can still search your skills.",
    tools: ["compress-pdf", "compress-image", "word-to-pdf"],
    sections: [
      [
        "Check what a recruiter can find",
        "Open your original PDF and search for a distinctive phrase from your work history, such as “inventory planning”. Copy a job title and its dates into a plain text editor. Keep that sample for comparison. If you can only select the whole page as a picture, go back to the editable resume and export a PDF directly. Compressing a screenshot will leave the words inside the image.",
      ],
      [
        "Try one change before compressing the whole resume",
        "Suppose your two-page resume is 870 KB and the application allows 500 KB. Make a copy of the source document, remove the headshot and export it again. If that test PDF weighs 210 KB, you have found a way to save 660 KB without cutting a single line of experience.",
      ],
      [
        "Keep the photo if the application requires it",
        "In that example, the 210 KB document leaves roughly 290 KB for the photo and any extra data the editor adds. Try Compress Image with a maximum JPG size of 150 KB. Replace the original picture in the source document with the smaller JPG. Export again or use Word to PDF for a DOCX file. Check the new PDF size because your editor may re-encode the picture.",
      ],
      [
        "If you only have the PDF",
        "For a PDF up to 25 MB, open Compress PDF and choose Recommended Compression. This option sends the file to the conversion server. Leave the maximum size field empty, even if the portal lists a matching limit. When KB mode shrinks a document, it turns each page into an image and removes selectable text and working links. A text-heavy resume may already be compact, so a compression level can return the original file unchanged.",
      ],
      [
        "Test the file you plan to submit",
        "Open the downloaded copy and check its size in file properties. Repeat the phrase search and compare the pasted job title and dates with your first sample. In a two-column layout, check that a skill from the sidebar has not slipped between the job title and the date. Test your portfolio link, then review the portal preview and correct any fields it filled in incorrectly.",
      ],
    ],
  },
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
