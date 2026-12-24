import 'dart:math';
import 'dart:typed_data';
import 'dart:ui';

import 'package:archive/archive.dart';
import 'package:pdfx/pdfx.dart' as pdfx;
import 'package:syncfusion_flutter_pdf/pdf.dart';

class OrganizePageSpec {
  final int sourceIndex; // -1 for blank page
  final int rotation; // 0, 90, 180, 270
  const OrganizePageSpec({required this.sourceIndex, this.rotation = 0});
}

class ExtractedPdfPage {
  final int pageNumber;
  final String text;
  const ExtractedPdfPage({required this.pageNumber, required this.text});
}

class PdfService {
  static PdfPageRotateAngle _toRotateAngle(int deg) {
    final norm = ((deg % 360) + 360) % 360;
    return switch (norm) {
      90 => PdfPageRotateAngle.rotateAngle90,
      180 => PdfPageRotateAngle.rotateAngle180,
      270 => PdfPageRotateAngle.rotateAngle270,
      _ => PdfPageRotateAngle.rotateAngle0,
    };
  }

  static int _fromRotateAngle(PdfPageRotateAngle angle) => switch (angle) {
        PdfPageRotateAngle.rotateAngle90 => 90,
        PdfPageRotateAngle.rotateAngle180 => 180,
        PdfPageRotateAngle.rotateAngle270 => 270,
        _ => 0,
      };

  static int getPageCount(Uint8List bytes) {
    final doc = PdfDocument(inputBytes: bytes);
    final count = doc.pages.count;
    doc.dispose();
    return count;
  }

  static Uint8List mergePdfs(List<Uint8List> inputs) {
    if (inputs.length < 2) {
      throw ArgumentError('Select at least 2 PDF files to merge.');
    }
    final out = PdfDocument();
    out.pageSettings.margins.all = 0;

    for (final raw in inputs) {
      final src = PdfDocument(inputBytes: raw);
      for (var i = 0; i < src.pages.count; i++) {
        final srcPage = src.pages[i];
        final template = srcPage.createTemplate();
        out.pageSettings.size = template.size;
        out.pageSettings.orientation = template.size.width > template.size.height
            ? PdfPageOrientation.landscape
            : PdfPageOrientation.portrait;
        final newPage = out.pages.add();
        newPage.graphics.drawPdfTemplate(
          template,
          Offset.zero,
          template.size,
        );
      }
      src.dispose();
    }

    final saved = Uint8List.fromList(out.saveSync());
    out.dispose();
    return saved;
  }

  static Uint8List splitExtract(Uint8List bytes, List<int> zeroBasedIndices) {
    final src = PdfDocument(inputBytes: bytes);
    final out = PdfDocument();
    out.pageSettings.margins.all = 0;

    for (final idx in zeroBasedIndices) {
      if (idx < 0 || idx >= src.pages.count) continue;
      final template = src.pages[idx].createTemplate();
      out.pageSettings.size = template.size;
      out.pageSettings.orientation = template.size.width > template.size.height
          ? PdfPageOrientation.landscape
          : PdfPageOrientation.portrait;
      final page = out.pages.add();
      page.graphics.drawPdfTemplate(template, Offset.zero, template.size);
    }

    if (out.pages.count == 0) {
      src.dispose();
      out.dispose();
      throw FormatException('No valid pages selected.');
    }

    final saved = Uint8List.fromList(out.saveSync());
    src.dispose();
    out.dispose();
    return saved;
  }

  static Uint8List splitToZip(Uint8List bytes, List<int> zeroBasedIndices, String baseName) {
    final src = PdfDocument(inputBytes: bytes);
    final archive = Archive();

    for (final idx in zeroBasedIndices) {
      if (idx < 0 || idx >= src.pages.count) continue;
      final single = PdfDocument();
      single.pageSettings.margins.all = 0;
      final template = src.pages[idx].createTemplate();
      single.pageSettings.size = template.size;
      single.pageSettings.orientation = template.size.width > template.size.height
          ? PdfPageOrientation.landscape
          : PdfPageOrientation.portrait;
      final page = single.pages.add();
      page.graphics.drawPdfTemplate(template, Offset.zero, template.size);
      final singleBytes = Uint8List.fromList(single.saveSync());
      single.dispose();
      final name = '${baseName}_page_${(idx + 1).toString().padLeft(3, '0')}.pdf';
      archive.addFile(ArchiveFile(name, singleBytes.length, singleBytes));
    }

    src.dispose();
    final encoded = ZipEncoder().encode(archive);
    if (encoded == null) throw Exception('Could not build ZIP file.');
    return Uint8List.fromList(encoded);
  }

  static Uint8List organizePdf(Uint8List bytes, List<OrganizePageSpec> specs) {
    if (specs.isEmpty) throw ArgumentError('Keep at least one page.');
    final src = PdfDocument(inputBytes: bytes);
    final out = PdfDocument();
    out.pageSettings.margins.all = 0;
    final defaultSize = src.pages.count > 0 ? src.pages[0].size : PdfPageSize.a4;

    for (final spec in specs) {
      if (spec.sourceIndex == -1) {
        out.pageSettings.size = defaultSize;
        final blank = out.pages.add();
        if (spec.rotation != 0) blank.rotation = _toRotateAngle(spec.rotation);
        continue;
      }
      if (spec.sourceIndex < 0 || spec.sourceIndex >= src.pages.count) continue;
      final srcPage = src.pages[spec.sourceIndex];
      final template = srcPage.createTemplate();
      out.pageSettings.size = template.size;
      out.pageSettings.orientation = template.size.width > template.size.height
          ? PdfPageOrientation.landscape
          : PdfPageOrientation.portrait;
      final page = out.pages.add();
      page.graphics.drawPdfTemplate(template, Offset.zero, template.size);
      final totalRot = _fromRotateAngle(srcPage.rotation) + spec.rotation;
      page.rotation = _toRotateAngle(totalRot);
    }

    final saved = Uint8List.fromList(out.saveSync());
    src.dispose();
    out.dispose();
    return saved;
  }

  static Uint8List rotatePdf(Uint8List bytes, Map<int, int> rotationsByIndex) {
    final doc = PdfDocument(inputBytes: bytes);
    for (var i = 0; i < doc.pages.count; i++) {
      final delta = rotationsByIndex[i] ?? 0;
      if (delta != 0) {
        final cur = _fromRotateAngle(doc.pages[i].rotation);
        doc.pages[i].rotation = _toRotateAngle(cur + delta);
      }
    }
    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  /// Crops every page by percentage margins using template viewport clipping
  /// so it renders accurately across all Android/desktop PDF viewers.
  static Uint8List cropPdf(
    Uint8List bytes, {
    required double topPct,
    required double rightPct,
    required double bottomPct,
    required double leftPct,
    bool applyToAll = true,
  }) {
    final src = PdfDocument(inputBytes: bytes);
    final out = PdfDocument();
    out.pageSettings.margins.all = 0;

    for (var i = 0; i < src.pages.count; i++) {
      final template = src.pages[i].createTemplate();
      final tw = template.size.width;
      final th = template.size.height;

      if (!applyToAll && i != 0) {
        out.pageSettings.size = template.size;
        out.pages.add().graphics.drawPdfTemplate(template, Offset.zero, template.size);
        continue;
      }

      final l = (leftPct.clamp(0, 42) / 100.0) * tw;
      final r = (rightPct.clamp(0, 42) / 100.0) * tw;
      final t = (topPct.clamp(0, 42) / 100.0) * th;
      final b = (bottomPct.clamp(0, 42) / 100.0) * th;

      final newW = max(24.0, tw - l - r);
      final newH = max(24.0, th - t - b);

      out.pageSettings.size = Size(newW, newH);
      out.pageSettings.orientation =
          newW > newH ? PdfPageOrientation.landscape : PdfPageOrientation.portrait;
      final page = out.pages.add();
      page.graphics.drawPdfTemplate(template, Offset(-l, -t), Size(tw, th));
    }

    final saved = Uint8List.fromList(out.saveSync());
    src.dispose();
    out.dispose();
    return saved;
  }

  static Uint8List watermarkPdf(
    Uint8List bytes, {
    required String text,
    required Color color,
    required double opacity,
    required double fontSize,
    required double rotationDeg,
    required String position, // center | tile | top-left | top-right | bottom-left | bottom-right
  }) {
    final doc = PdfDocument(inputBytes: bytes);
    final font = PdfStandardFont(PdfFontFamily.helvetica, fontSize, style: PdfFontStyle.bold);
    final brush = PdfSolidBrush(PdfColor(
      (color.r * 255).round(),
      (color.g * 255).round(),
      (color.b * 255).round(),
    ));
    final size = font.measureString(text);

    for (var i = 0; i < doc.pages.count; i++) {
      final page = doc.pages[i];
      final pw = page.getClientSize().width;
      final ph = page.getClientSize().height;
      final g = page.graphics;

      void drawAt(double cx, double cy) {
        g.save();
        g.setTransparency(opacity.clamp(0.05, 1.0));
        g.translateTransform(cx, cy);
        g.rotateTransform(-rotationDeg);
        g.drawString(
          text,
          font,
          brush: brush,
          bounds: Rect.fromLTWH(-size.width / 2, -size.height / 2, size.width + 6, size.height + 6),
        );
        g.restore();
      }

      if (position == 'tile') {
        final stepX = max(150.0, size.width * 1.4);
        final stepY = max(110.0, fontSize * 3.5);
        for (var y = 60.0; y < ph; y += stepY) {
          for (var x = 60.0; x < pw; x += stepX) {
            drawAt(x, y);
          }
        }
      } else if (position == 'top-left') {
        drawAt(40 + size.width / 2, 40 + size.height / 2);
      } else if (position == 'top-right') {
        drawAt(pw - 40 - size.width / 2, 40 + size.height / 2);
      } else if (position == 'bottom-left') {
        drawAt(40 + size.width / 2, ph - 40 - size.height / 2);
      } else if (position == 'bottom-right') {
        drawAt(pw - 40 - size.width / 2, ph - 40 - size.height / 2);
      } else {
        drawAt(pw / 2, ph / 2);
      }
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Uint8List addPageNumbers(
    Uint8List bytes, {
    required String position, // bottom-center | bottom-right | bottom-left | top-center | top-right | top-left
    required String format, // page-of-total | num-of-total | page-num | num-only
    int startNumber = 1,
    bool skipFirstPage = false,
    double fontSize = 11,
  }) {
    final doc = PdfDocument(inputBytes: bytes);
    final font = PdfStandardFont(PdfFontFamily.helvetica, fontSize);
    final brush = PdfSolidBrush(PdfColor(51, 65, 85));
    final total = doc.pages.count;

    for (var i = 0; i < total; i++) {
      if (skipFirstPage && i == 0) continue;
      final num = startNumber + i - (skipFirstPage ? 1 : 0);
      final dispTotal = total - (skipFirstPage ? 1 : 0) + (startNumber - 1);
      final label = switch (format) {
        'page-of-total' => 'Page $num of $dispTotal',
        'num-of-total' => '$num / $dispTotal',
        'page-num' => 'Page $num',
        _ => '$num',
      };

      final page = doc.pages[i];
      final pw = page.getClientSize().width;
      final ph = page.getClientSize().height;
      final sz = font.measureString(label);

      const margin = 20.0;
      double x = (pw - sz.width) / 2;
      if (position.endsWith('left')) x = margin;
      if (position.endsWith('right')) x = pw - sz.width - margin;
      final y = position.startsWith('top') ? margin : ph - margin - sz.height;

      page.graphics.drawString(label, font, brush: brush, bounds: Rect.fromLTWH(x, y, sz.width + 6, sz.height + 4));
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Uint8List signPdf(
    Uint8List pdfBytes, {
    required Uint8List signaturePngBytes,
    required int pageIndex,
    required double xPct,
    required double yPct,
    required double widthPct,
    String? dateStamp,
  }) {
    final doc = PdfDocument(inputBytes: pdfBytes);
    final safeIdx = pageIndex.clamp(0, doc.pages.count - 1);
    final page = doc.pages[safeIdx];
    final sz = page.getClientSize();

    final sigImg = PdfBitmap(signaturePngBytes);
    final drawW = sz.width * widthPct.clamp(0.1, 0.75);
    final drawH = drawW * (sigImg.height / max(1, sigImg.width));
    final x = (xPct * sz.width).clamp(4.0, max(4.0, sz.width - drawW - 4)).toDouble();
    final y = (yPct * sz.height).clamp(4.0, max(4.0, sz.height - drawH - 18)).toDouble();

    page.graphics.drawImage(sigImg, Rect.fromLTWH(x, y, drawW, drawH));

    if (dateStamp != null && dateStamp.trim().isNotEmpty) {
      final font = PdfStandardFont(PdfFontFamily.helvetica, 9);
      page.graphics.drawString(
        dateStamp.trim(),
        font,
        brush: PdfSolidBrush(PdfColor(71, 85, 105)),
        bounds: Rect.fromLTWH(x, y + drawH + 2, max(drawW, 120.0), 14),
      );
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Uint8List protectPdf(Uint8List bytes, String password, {bool aes256 = true}) {
    if (password.trim().isEmpty) throw ArgumentError('Password cannot be empty.');
    final doc = PdfDocument(inputBytes: bytes);
    doc.security.userPassword = password;
    doc.security.ownerPassword = password;
    doc.security.algorithm = aes256
        ? PdfEncryptionAlgorithm.aesx256BitRevision6
        : PdfEncryptionAlgorithm.rc4x128Bit;
    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Uint8List unlockPdf(Uint8List bytes, String password) {
    final doc = PdfDocument(inputBytes: bytes, password: password);
    doc.security.userPassword = '';
    doc.security.ownerPassword = '';
    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static ({Uint8List bytes, int recovered, int total}) repairPdf(Uint8List bytes) {
    final src = PdfDocument(inputBytes: bytes);
    final total = src.pages.count;
    final out = PdfDocument();
    out.pageSettings.margins.all = 0;
    var recovered = 0;

    for (var i = 0; i < total; i++) {
      try {
        final template = src.pages[i].createTemplate();
        out.pageSettings.size = template.size;
        out.pages.add().graphics.drawPdfTemplate(template, Offset.zero, template.size);
        recovered++;
      } catch (_) {
        // Skip damaged page object
      }
    }

    src.dispose();
    if (recovered == 0) {
      out.dispose();
      throw Exception('Could not recover readable pages from this PDF.');
    }
    final saved = Uint8List.fromList(out.saveSync());
    out.dispose();
    return (bytes: saved, recovered: recovered, total: total);
  }

  static Uint8List compressLossless(Uint8List bytes) {
    final doc = PdfDocument(inputBytes: bytes);
    doc.compressionLevel = PdfCompressionLevel.best;
    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Future<Uint8List> compressRaster(
    Uint8List bytes, {
    double dpiScale = 1.4,
    int quality = 70,
    void Function(double progress)? onProgress,
  }) async {
    final doc = await pdfx.PdfDocument.openData(bytes);
    final images = <Uint8List>[];
    for (var i = 1; i <= doc.pagesCount; i++) {
      final page = await doc.getPage(i);
      final w = max(200.0, page.width * dpiScale);
      final h = max(200.0, page.height * dpiScale);
      final rendered = await page.render(
        width: w,
        height: h,
        format: pdfx.PdfPageImageFormat.jpeg,
        backgroundColor: '#FFFFFF',
        quality: quality,
      );
      await page.close();
      if (rendered != null) images.add(rendered.bytes);
      onProgress?.call(i / doc.pagesCount);
    }
    await doc.close();

    final rasterPdf = imagesToPdf(images, pageSize: 'fit', marginPt: 0);
    final lossless = compressLossless(bytes);
    return lossless.length < rasterPdf.length ? lossless : rasterPdf;
  }

  static Uint8List imagesToPdf(
    List<Uint8List> imageBytesList, {
    String pageSize = 'a4', // a4 | letter | fit
    double marginPt = 18,
  }) {
    if (imageBytesList.isEmpty) throw ArgumentError('Add at least one image.');
    final doc = PdfDocument();
    doc.pageSettings.margins.all = 0;

    for (final imgBytes in imageBytesList) {
      final bmp = PdfBitmap(imgBytes);
      final iw = bmp.width.toDouble();
      final ih = bmp.height.toDouble();

      Size pSize;
      double m = marginPt;
      if (pageSize == 'fit') {
        pSize = Size(iw, ih);
        m = 0;
      } else {
        final base = pageSize == 'letter' ? PdfPageSize.letter : PdfPageSize.a4;
        final isLand = iw > ih;
        pSize = isLand ? Size(base.height, base.width) : base;
      }

      doc.pageSettings.size = pSize;
      doc.pageSettings.orientation =
          pSize.width > pSize.height ? PdfPageOrientation.landscape : PdfPageOrientation.portrait;
      final page = doc.pages.add();
      final maxW = max(20.0, pSize.width - m * 2);
      final maxH = max(20.0, pSize.height - m * 2);
      final scale = min(maxW / max(1.0, iw), maxH / max(1.0, ih));
      final dw = iw * scale;
      final dh = ih * scale;
      page.graphics.drawImage(
        bmp,
        Rect.fromLTWH((pSize.width - dw) / 2, (pSize.height - dh) / 2, dw, dh),
      );
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  /// Places Front & Back of an ID/NID card onto one printable A4 PDF sheet with dashed cut guides.
  static Uint8List idCardPairToA4Pdf(Uint8List frontBytes, Uint8List? backBytes) {
    final doc = PdfDocument();
    doc.pageSettings.margins.all = 0;
    doc.pageSettings.size = PdfPageSize.a4;
    final page = doc.pages.add();
    final pw = PdfPageSize.a4.width;

    // CR80 scaled slightly for comfortable reading/photocopy
    const slotW = 242.65 * 1.15;
    const slotH = 153.0 * 1.15;

    final guidePen = PdfPen(PdfColor(180, 188, 198), width: 0.75);
    guidePen.dashStyle = PdfDashStyle.dash;

    void drawCard(Uint8List bytes, double centerY) {
      final bmp = PdfBitmap(bytes);
      final fit = min(slotW / max(1, bmp.width), slotH / max(1, bmp.height));
      final w = bmp.width * fit;
      final h = bmp.height * fit;
      final x = (pw - w) / 2;
      final y = centerY - h / 2;
      page.graphics.drawRectangle(
        pen: guidePen,
        bounds: Rect.fromLTWH(x - 6, y - 6, w + 12, h + 12),
      );
      page.graphics.drawImage(bmp, Rect.fromLTWH(x, y, w, h));
    }

    if (backBytes != null) {
      drawCard(frontBytes, 295);
      drawCard(backBytes, 540);
    } else {
      drawCard(frontBytes, 421);
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static List<ExtractedPdfPage> extractTextByPage(Uint8List bytes) {
    final doc = PdfDocument(inputBytes: bytes);
    final extractor = PdfTextExtractor(doc);
    final pages = <ExtractedPdfPage>[];
    for (var i = 0; i < doc.pages.count; i++) {
      final text = extractor.extractText(startPageIndex: i, endPageIndex: i).trim();
      pages.add(ExtractedPdfPage(pageNumber: i + 1, text: text));
    }
    doc.dispose();
    return pages;
  }

  static Future<List<Uint8List>> renderPagesToImages(
    Uint8List bytes, {
    double scale = 2.0,
    bool asPng = false,
    int quality = 90,
    int maxPages = 40,
    void Function(double progress)? onProgress,
  }) async {
    final doc = await pdfx.PdfDocument.openData(bytes);
    final out = <Uint8List>[];
    final total = min(doc.pagesCount, maxPages);
    for (var i = 1; i <= total; i++) {
      final page = await doc.getPage(i);
      final rendered = await page.render(
        width: page.width * scale,
        height: page.height * scale,
        format: asPng ? pdfx.PdfPageImageFormat.png : pdfx.PdfPageImageFormat.jpeg,
        backgroundColor: '#FFFFFF',
        quality: quality,
      );
      await page.close();
      if (rendered != null) out.add(rendered.bytes);
      onProgress?.call(i / total);
    }
    await doc.close();
    return out;
  }

  /// Creates a searchable PDF placing an invisible text layer behind each scanned page image.
  static Uint8List buildSearchablePdf(List<({Uint8List imageBytes, String text})> pages) {
    final doc = PdfDocument();
    doc.pageSettings.margins.all = 0;
    final font = PdfStandardFont(PdfFontFamily.helvetica, 9);

    for (final p in pages) {
      final bmp = PdfBitmap(p.imageBytes);
      const pdfW = 595.28;
      final pdfH = pdfW * (bmp.height / max(1, bmp.width));
      doc.pageSettings.size = Size(pdfW, pdfH);
      final page = doc.pages.add();

      // Invisible selectable text layer
      final sanitized = p.text.replaceAll(RegExp(r'[^\x20-\x7E\n]'), ' ').trim();
      if (sanitized.isNotEmpty) {
        page.graphics.save();
        page.graphics.setTransparency(0.0);
        page.graphics.drawString(
          sanitized,
          font,
          brush: PdfSolidBrush(PdfColor(0, 0, 0)),
          bounds: Rect.fromLTWH(20, 20, pdfW - 40, pdfH - 40),
        );
        page.graphics.restore();
      }

      page.graphics.drawImage(bmp, Rect.fromLTWH(0, 0, pdfW, pdfH));
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }
}
