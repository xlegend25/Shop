import { createWorker } from 'tesseract.js';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

async function pages(file: File): Promise<(File | HTMLCanvasElement)[]> {
  if (file.type !== 'application/pdf') return [file];
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const out: HTMLCanvasElement[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
    await page.render({ canvasContext: canvas.getContext('2d')!, viewport }).promise;
    out.push(canvas);
  }
  return out;
}
export async function readBill(file: File): Promise<string> {
  const images = await pages(file);
  const worker = await createWorker('eng');
  try {
    let text = '';
    for (const image of images) text += (await worker.recognize(image)).data.text + '\n';
    return text;
  } finally { await worker.terminate(); }
}
