import { jsPDF } from 'jspdf';

/**
 * Saves a rendered certificate canvas as a landscape A4 PDF using jsPDF.
 */
export function saveCertificateCanvasAsPdf(canvas: HTMLCanvasElement, certNumber: string): void {
  const safeId = (certNumber || 'preview').replace(/[^A-Za-z0-9_-]/g, '-');
  const imgData = canvas.toDataURL('image/png');

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm

  // Dark slate backdrop matching certificate canvas
  doc.setFillColor(11, 18, 32);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  const margin = 8;
  const maxW = pageWidth - margin * 2;
  const maxH = pageHeight - margin * 2;
  const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);

  const drawW = canvas.width * ratio;
  const drawH = canvas.height * ratio;
  const offsetX = (pageWidth - drawW) / 2;
  const offsetY = (pageHeight - drawH) / 2;

  doc.addImage(imgData, 'PNG', offsetX, offsetY, drawW, drawH, undefined, 'FAST');
  doc.save(`certificate-${safeId}.pdf`);
}
