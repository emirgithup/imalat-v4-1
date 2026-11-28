/**
 * Numune kartını (DOM) yüksek çözünürlüklü görsele çevirir ve paylaşım
 * yardımcılarını sağlar. Kart görseli üreten tüm ekranlar bunu kullanır.
 */

// html2canvas (~200 KB) sadece kart görseli alınırken gerekir: ilk açılışı yavaşlatmasın diye ayrı yüklenir
let html2canvasModule: Promise<typeof import('html2canvas')> | null = null;
const loadHtml2Canvas = async () => {
  html2canvasModule ??= import('html2canvas');
  return (await html2canvasModule).default;
};

/** Paylaşım anında beklememek için kütüphaneyi arka planda önceden yükler. */
export const preloadCardCapture = (): void => {
  void loadHtml2Canvas().catch(() => { html2canvasModule = null; });
};

const renderCardCanvas = async (elementId: string): Promise<HTMLCanvasElement> => {
  const cardElement = document.getElementById(elementId);
  if (!cardElement) throw new Error(`Kart bulunamadı: ${elementId}`);

  const html2canvas = await loadHtml2Canvas();
  return html2canvas(cardElement, {
    useCORS: true,
    scale: 4, // Yüksek kalite
    width: 250, 
    windowWidth: 250,
    backgroundColor: "#ffffff",
    logging: false,
    onclone: (clonedDoc: Document) => {
      const card = clonedDoc.getElementById(elementId);
      if (card) {
        // Telefon için küçültülmüş kart stilleri görsele yansımasın
        card.classList.remove('card-compact');

        // Ana Kart Stilleri
        card.style.width = '250px';
        card.style.height = 'auto'; 
        card.style.minHeight = 'auto';
        card.style.borderRadius = '0';
        card.style.border = 'none';
        card.style.padding = '0';
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.boxShadow = 'none';
        card.style.fontFamily = 'Arial, sans-serif'; // Garantili font

        // Gizlenecek elementler
        const hiddenEls = card.querySelectorAll('.print\\:hidden');
        hiddenEls.forEach(el => {
          (el as HTMLElement).style.display = 'none';
        });

        // --- GÖRSEL ALANI DÜZELTMELERİ ---
        const badges = card.querySelectorAll('.img-badge');
        badges.forEach(b => {
           const el = b as HTMLElement;
           const text = el.innerText;

           // Renkleri netleştir
           if(text.includes('MODEL')) el.style.backgroundColor = '#eef2ff'; 
           else el.style.backgroundColor = '#ecfeff';
           el.style.borderColor = '#cbd5e1';

           // Rozet içindeki metinlerin kesilmesini önle
           const pTags = el.querySelectorAll('p');
           pTags.forEach(p => {
             p.style.lineHeight = '1.4';
             p.style.paddingBottom = '4px'; // Harf kuyrukları için ekstra boşluk
             p.style.marginBottom = '0';
             p.style.overflow = 'visible';
             p.style.whiteSpace = 'normal'; // Satır sarmaya izin ver gerekirse
           });
        });

        // Mühür Alanı Düzeltmeleri
        const stampTexts = card.querySelectorAll('.stamp-container span');
        stampTexts.forEach(s => {
            (s as HTMLElement).style.lineHeight = '1.2';
            (s as HTMLElement).style.paddingBottom = '2px';
        });

        // ROZET (Status Pill) Düzeltmesi - GÖRÜNÜRLÜK FIX
        const statusPill = card.querySelector('.status-pill');
        if(statusPill) {
           const el = statusPill as HTMLElement;
           const textSpan = el.querySelector('span');
           const isApproved = textSpan?.innerText.includes('ONAYLI');

           // Container Stilleri - DİNAMİK GENİŞLİK
           el.style.width = 'auto'; // İçeriğe göre genişle
           el.style.minWidth = '50px';
           el.style.display = 'flex'; // inline-flex yerine flex daha güvenli olabilir
           el.style.justifyContent = 'center';
           el.style.alignItems = 'center'; 

           // Padding ayarı
           el.style.padding = '6px 12px'; 

           el.style.borderRadius = '20px';
           el.style.backgroundColor = isApproved ? '#10b981' : '#fb923c'; 
           el.style.border = 'none';
           el.style.opacity = '1';
           el.style.visibility = 'visible';

           // Yazı Stilleri - KESİN GÖRÜNÜRLÜK
           if (textSpan) {
               const span = textSpan as HTMLElement;
               span.style.color = '#000000'; // Siyah
               span.style.fontSize = '9px';
               span.style.fontWeight = '900';
               span.style.letterSpacing = '0.1em';
               span.style.lineHeight = '1.2'; 
               span.style.whiteSpace = 'nowrap';
               span.style.padding = '0'; 
               span.style.margin = '0';
               span.style.display = 'block';
               span.style.position = 'relative';
               span.style.zIndex = '10';
           }
        }

        const imgArea = card.querySelector('.img-area');
        if (imgArea) {
          (imgArea as HTMLElement).style.height = 'auto';
          (imgArea as HTMLElement).style.minHeight = '220px'; // Biraz daha yüksek
          (imgArea as HTMLElement).style.flex = 'none';
          (imgArea as HTMLElement).style.borderBottom = '1px solid #e2e8f0';
          (imgArea as HTMLElement).style.display = 'block';

          const img = imgArea.querySelector('img');
          if(img) {
              img.style.padding = '0';
              img.style.width = '100%';
              img.style.height = 'auto';
              img.style.objectFit = 'contain';
              img.style.position = 'relative';
          }
        }

        // --- İÇERİK ALANI DÜZELTMELERİ ---
        const contentArea = card.querySelector('.content-area');
        if (contentArea) {
          (contentArea as HTMLElement).style.padding = '10px';
          (contentArea as HTMLElement).style.gap = '6px';

          // Grid yapısını yeniden oluştur (html2canvas grid gap sorunlarını önlemek için)
          const grids = contentArea.querySelectorAll('.grid');
          const allItems: HTMLElement[] = [];
          grids.forEach(g => {
            g.querySelectorAll(':scope > div').forEach(i => allItems.push(i as HTMLElement));
            g.remove();
          });

          const newGrid = clonedDoc.createElement('div');
          newGrid.style.display = 'grid';
          newGrid.style.gridTemplateColumns = 'repeat(2, 1fr)';
          newGrid.style.gap = '6px'; // Gap artırıldı

          const colorMap: Record<string, { bg: string, border: string }> = {
            'TARİH': { bg: '#f1f5f9', border: '#e2e8f0' },
            'FİRMA': { bg: '#ffedd5', border: '#fed7aa' },
            'BEDEN': { bg: '#ede9fe', border: '#ddd6fe' },
            'GRAMAJ': { bg: '#ffe4e6', border: '#fecdd3' },
            'SÜRE': { bg: '#e0f2fe', border: '#bae6fd' },
            'KRİTİK': { bg: '#fef3c7', border: '#fde68a' },
            'İPLİK CİNSİ': { bg: '#d1fae5', border: '#a7f3d0' },
            'DÜĞME (ÇAP \\ ADET)': { bg: '#ccfbf1', border: '#99f6e4' },
            'DÜĞME (ÇAP / ADET)': { bg: '#ccfbf1', border: '#99f6e4' },
            'DÜĞME': { bg: '#ccfbf1', border: '#99f6e4' },
            'FERMUAR BOYU': { bg: '#fae8ff', border: '#f5d0fe' },
            'FERMUAR': { bg: '#fae8ff', border: '#f5d0fe' }
          };

          allItems.forEach(item => {
            const labelEl = item.querySelector('span.label-text');
            const labelText = labelEl ? (labelEl as HTMLElement).innerText.trim() : '';
            const style = colorMap[labelText] || { bg: '#f8fafc', border: '#cbd5e1' };

            // Kutu Stilleri (Kompakt ve Dengeli)
            item.style.padding = '4px 3px';
            item.style.minHeight = '42px';
            item.style.height = 'auto';
            item.style.border = `1px solid ${style.border}`;
            item.style.backgroundColor = style.bg;
            item.style.display = 'flex';
            item.style.flexDirection = 'column';
            item.style.alignItems = 'center';
            item.style.justifyContent = 'center';
            item.style.borderRadius = '7px';
            item.style.overflow = 'visible'; // Taşan yazıları kesme

            // Label Stilleri
            const labels = item.querySelectorAll('span.label-text');
            labels.forEach(l => { 
                (l as HTMLElement).style.fontSize = '8px';
                (l as HTMLElement).style.fontWeight = '900';
                (l as HTMLElement).style.color = '#475569';
                (l as HTMLElement).style.marginBottom = '1.5px';
                (l as HTMLElement).style.display = 'block';
            });

            // Değer Stilleri
            const vals = item.querySelectorAll('span.val-text');
            vals.forEach(v => { 
                (v as HTMLElement).style.fontSize = '12px';
                (v as HTMLElement).style.fontWeight = '900'; 
                (v as HTMLElement).style.color = '#000000';
                (v as HTMLElement).style.lineHeight = '1.3';
                (v as HTMLElement).style.paddingBottom = '2px';
                (v as HTMLElement).style.display = 'block';
                (v as HTMLElement).style.overflow = 'visible';
            });

            // Saat Stilleri
            const timeTexts = item.querySelectorAll('span.time-text');
            timeTexts.forEach(t => { 
                (t as HTMLElement).style.fontSize = '7.5px';
                (t as HTMLElement).style.fontWeight = '800'; 
                (t as HTMLElement).style.color = '#64748b';
                (t as HTMLElement).style.marginTop = '1px'; 
                (t as HTMLElement).style.display = 'block';
                (t as HTMLElement).style.overflow = 'visible';
            });

            if (labelText.includes('İPLİK')) {
               item.style.gridColumn = '1 / -1';
            }
            newGrid.appendChild(item);
          });
          contentArea.insertBefore(newGrid, contentArea.firstChild);
        }

        const notes = card.querySelector('.notes-area');
        if (notes) {
          (notes as HTMLElement).style.marginTop = '6px';
          (notes as HTMLElement).style.backgroundColor = '#fffbeb'; 
          (notes as HTMLElement).style.padding = '10px 12px';
          (notes as HTMLElement).style.border = '1px solid #fde68a';
          (notes as HTMLElement).style.borderRadius = '10px';
          const p = notes.querySelector('p');
          if (p) { 
            p.style.fontSize = '10.5px'; 
            p.style.fontWeight = '900'; 
            p.style.lineHeight = '1.4'; 
            p.style.color = '#000000';
            p.style.whiteSpace = 'pre-wrap';
            p.style.wordBreak = 'break-word';
            p.style.paddingBottom = '2px';
          }
        }
      }
    }
  });
};

const canvasToBlob = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Görsel dönüştürülemedi.'))), type, quality);
  });

/** Kartı JPEG data URL olarak döndürür (önizleme ve indirme için). */
export const captureExportCard = async (elementId: string): Promise<string | null> => {
  try {
    const canvas = await renderCardCanvas(elementId);
    return canvas.toDataURL('image/jpeg', 0.95);
  } catch (error) {
    console.error('captureExportCard hatası: ', error);
    return null;
  }
};

/** Kartı paylaşılabilir JPEG dosyası olarak döndürür. */
export const captureCardFile = async (elementId: string, fileName: string): Promise<File> => {
  const canvas = await renderCardCanvas(elementId);
  const blob = await canvasToBlob(canvas, 'image/jpeg', 0.95);
  return new File([blob], fileName, { type: 'image/jpeg' });
};

/** Kartı PNG olarak üretir (panoya kopyalama için; panolar sadece PNG kabul eder). */
export const captureCardPng = async (elementId: string): Promise<Blob> =>
  canvasToBlob(await renderCardCanvas(elementId), 'image/png');

/** Herhangi bir görseli (URL veya data URL) PNG'ye çevirir. */
export const imageToPng = async (src: string): Promise<Blob> => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tuval hazırlanamadı.');
  ctx.drawImage(img, 0, 0);
  return canvasToBlob(canvas, 'image/png');
};

/**
 * Görseli panoya kopyalar. Tıklama anında, ilk await'ten ÖNCE çağrılmalıdır:
 * Safari panoya yazmaya sadece kullanıcı etkileşimi sırasında izin verir.
 * Görselin hazırlanması süren Promise olarak verilir ve tarayıcı onu bekler.
 */
export const copyPngToClipboard = (png: Promise<Blob>): Promise<void> => {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    return Promise.reject(new Error('Tarayıcınız görsel kopyalamayı desteklemiyor.'));
  }
  return navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
};

/** Telefon/tablet gibi dokunmatik cihazlarda sistem paylaşım menüsü tercih edilir. */
export const prefersNativeShare = (): boolean =>
  typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

export const safeFileName = (modelCode?: string, customerName?: string): string => {
  const clean = (s: string | undefined, fallback: string) =>
    (s || fallback).replace(/[^a-z0-9]/gi, '_');
  return `${clean(modelCode, 'model')}_${clean(customerName, 'musteri')}.jpg`;
};
