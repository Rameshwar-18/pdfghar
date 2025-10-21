import React, { useState } from 'react';

function PdfToDocxConverter() {
  const [pdfFile, setPdfFile] = useState(null);
  const [status, setStatus] = useState('');

  const handleFileChange = (e) => {
    setPdfFile(e.target.files[0]);
    setStatus('');
  };

  const handleConvert = async () => {
    if (!pdfFile) {
      setStatus('Please select a PDF file.');
      return;
    }

    setStatus('Converting...');
    const formData = new FormData();
    formData.append('file', pdfFile);

    try {
      const response = await fetch('http://127.0.0.1:5000/convert', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Conversion failed');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pdfFile.name.replace(/\.pdf$/i, '.docx');
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setStatus('Conversion successful! Download should start automatically.');
    } catch (error) {
      setStatus('Conversion failed. Please try again.');
    }
  };

  return (
    <div style={{padding:16, maxWidth:360}}>
      <h3>PDF to Word Converter</h3>
      <input
        type="file"
        accept=".pdf"
        onChange={handleFileChange}
      />
      <br /><br />
      <button onClick={handleConvert} disabled={!pdfFile}>
        Convert to DOCX
      </button>
      <p>{status}</p>
    </div>
  );
}

export default PdfToDocxConverter;
