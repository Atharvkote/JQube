// JQube Platform — PDF Exporter Utility (TS)
// High-fidelity vector/canvas PDF report generation utilizing html2canvas and jsPDF.

import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { toast } from 'sonner';

export interface PDFExportOptions {
  timeRange?: string;
  filename?: string;
  orientation?: 'portrait' | 'landscape';
}

/**
 * Captures an application DOM container and generates an executive PDF document.
 * Provides explicit progress and error states via Sonner notifications.
 */
export async function generateDashboardPDF(
  element: HTMLElement | null,
  options: PDFExportOptions = {}
): Promise<void> {
  if (!element) {
    const errorMsg = 'Target DOM element for PDF export was not found or is unmounted.';
    toast.error('PDF Export Failed', { description: errorMsg });
    throw new Error(errorMsg);
  }

  const toastId = toast.loading('Rendering PDF document from live canvas telemetry...');

  try {
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: '#07090E',
      windowWidth: element.scrollWidth,
      windowHeight: element.scrollHeight,
    });

    const imgData = canvas.toDataURL('image/png');
    const isLandscape = options.orientation !== 'portrait';

    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'px',
      format: [canvas.width, canvas.height],
    });

    pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
    const filename =
      options.filename || `jqube-security-report-${new Date().toISOString().split('T')[0]}.pdf`;
    pdf.save(filename);

    toast.success('Executive PDF Report exported successfully!', { id: toastId });
  } catch (err: any) {
    console.error('[PDF Exporter] Generation failed:', err);
    toast.error('Failed to generate PDF report', {
      id: toastId,
      description: err?.message || 'Error compiling high-resolution canvas to PDF format.',
    });
    throw err;
  }
}
