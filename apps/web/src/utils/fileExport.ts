import {
  isNativeAndroidApp,
  nativePrintHtmlDocument,
  nativeShareTextFile,
} from '../native/androidBridge.ts';
import {
  isNativeIOSApp,
  nativeIOSPrintHtmlDocument,
  nativeIOSShareTextFile,
} from '../native/iosBridge.ts';

/**
 * Exports a UTF-8 text file (CSV, encrypted JSON backup, HTML) reliably across both
 * Capacitor Android (via native FileProvider Share/Save sheet) and Web browsers.
 */
export async function exportTextFile(params: {
  fileName: string;
  mimeType: string;
  content: string;
  dialogTitle?: string;
}): Promise<boolean> {
  if (isNativeAndroidApp()) {
    const ok = await nativeShareTextFile(params);
    if (ok) return true;
  }
  if (isNativeIOSApp()) {
    const ok = await nativeIOSShareTextFile(params);
    if (ok) return true;
  }

  // Standard Web browser download fallback
  const blob = new Blob([params.content], { type: `${params.mimeType};charset=utf-8;` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Opens the native Android Print / Save-as-PDF sheet on Android APK,
 * or browser print popup (with file download fallback) on Web.
 */
export async function exportPrintablePdfReport(params: {
  jobName: string;
  fallbackFileName: string;
  html: string;
}): Promise<boolean> {
  if (isNativeAndroidApp()) {
    const printed = await nativePrintHtmlDocument({
      jobName: params.jobName,
      html: params.html,
    });
    if (printed) return true;
    return nativeShareTextFile({
      fileName: params.fallbackFileName,
      mimeType: 'text/html',
      content: params.html,
      dialogTitle: params.jobName,
    });
  }
  if (isNativeIOSApp()) {
    const printed = await nativeIOSPrintHtmlDocument({
      jobName: params.jobName,
      html: params.html,
    });
    if (printed) return true;
    return nativeIOSShareTextFile({
      fileName: params.fallbackFileName,
      mimeType: 'text/html',
      content: params.html,
      dialogTitle: params.jobName,
    });
  }

  const popup = window.open('', '_blank', 'width=900,height=720');
  if (popup) {
    popup.document.write(params.html);
    popup.document.close();
    popup.focus();
    setTimeout(() => popup.print(), 250);
    return true;
  }

  return exportTextFile({
    fileName: params.fallbackFileName,
    mimeType: 'text/html',
    content: params.html,
    dialogTitle: params.jobName,
  });
}

/**
 * Compresses an uploaded receipt image into a lightweight JPEG Data URL (max 1024px)
 * to prevent Android WebView localStorage quota exhaustion.
 */
export function compressReceiptImage(file: File, maxDimension = 1024, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Invalid image payload.'));
        return;
      }
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        try {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const compressed = canvas.toDataURL('image/jpeg', quality);
          resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
