import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui';

import 'package:archive/archive.dart';
import 'package:excel/excel.dart' as xl;
import 'package:syncfusion_flutter_pdf/pdf.dart';
import 'package:xml/xml.dart';

import 'pdf_service.dart';

class OfficeService {
  static String extractTextFromDocx(Uint8List bytes) {
    final archive = ZipDecoder().decodeBytes(bytes);
    final entry = archive.files.firstWhere(
      (f) => f.name == 'word/document.xml',
      orElse: () => throw FormatException('Invalid .docx file (missing word/document.xml).'),
    );
    final xmlStr = utf8.decode(entry.content as List<int>);
    final doc = XmlDocument.parse(xmlStr);
    final buf = StringBuffer();

    for (final p in doc.findAllElements('w:p')) {
      final line = p.findAllElements('w:t').map((t) => t.innerText).join();
      if (line.trim().isNotEmpty) {
        buf.writeln(line.trim());
      }
    }
    return buf.toString().trim();
  }

  static String extractTextFromSpreadsheet(Uint8List bytes, String filename) {
    if (filename.toLowerCase().endsWith('.csv')) {
      return utf8.decode(bytes, allowMalformed: true);
    }
    final excel = xl.Excel.decodeBytes(bytes);
    final buf = StringBuffer();
    for (final tableName in excel.tables.keys) {
      buf.writeln('Sheet: $tableName');
      final table = excel.tables[tableName]!;
      for (final row in table.rows) {
        final cells = row.map((c) => c?.value?.toString() ?? '').toList();
        if (cells.any((c) => c.trim().isNotEmpty)) {
          buf.writeln(cells.join(' | '));
        }
      }
      buf.writeln();
    }
    return buf.toString().trim();
  }

  static Uint8List textToPdf(String text, {String title = 'Document'}) {
    final doc = PdfDocument();
    doc.pageSettings.size = PdfPageSize.a4;
    doc.pageSettings.margins.all = 40;
    doc.documentInformation.title = title;

    final bodyFont = PdfStandardFont(PdfFontFamily.helvetica, 11);
    final h1Font = PdfStandardFont(PdfFontFamily.helvetica, 18, style: PdfFontStyle.bold);
    final h2Font = PdfStandardFont(PdfFontFamily.helvetica, 14, style: PdfFontStyle.bold);
    final darkBrush = PdfSolidBrush(PdfColor(15, 23, 42));
    final mutedBrush = PdfSolidBrush(PdfColor(51, 65, 85));

    var page = doc.pages.add();
    var y = 0.0;
    final pageW = page.getClientSize().width;
    final pageH = page.getClientSize().height;

    void ensureSpace(double needed) {
      if (y + needed > pageH) {
        page = doc.pages.add();
        y = 0;
      }
    }

    for (final rawLine in text.replaceAll('\r\n', '\n').split('\n')) {
      final line = rawLine.trimRight();
      if (line.trim().isEmpty) {
        y += 8;
        continue;
      }
      final safe = line.replaceAll(RegExp(r'[^\x20-\x7E\t]'), ' ');
      PdfFont font = bodyFont;
      PdfBrush brush = mutedBrush;
      var display = safe;
      var gapAfter = 6.0;

      if (safe.startsWith('# ')) {
        font = h1Font;
        brush = darkBrush;
        display = safe.substring(2).trim();
        y += 6;
        gapAfter = 10;
      } else if (safe.startsWith('## ')) {
        font = h2Font;
        brush = darkBrush;
        display = safe.substring(3).trim();
        y += 4;
        gapAfter = 8;
      } else if (safe.startsWith('### ')) {
        font = PdfStandardFont(PdfFontFamily.helvetica, 12, style: PdfFontStyle.bold);
        brush = darkBrush;
        display = safe.substring(4).trim();
        gapAfter = 6;
      } else if (safe.startsWith('- ') || safe.startsWith('* ')) {
        display = '• ${safe.substring(2).trim()}';
      }

      final layout = PdfTextElement(
        text: display.replaceAll('**', ''),
        font: font,
        brush: brush,
      ).draw(
        page: page,
        bounds: Rect.fromLTWH(0, y, pageW, pageH - y),
      );

      if (layout == null) {
        page = doc.pages.add();
        y = 0;
        final retry = PdfTextElement(
          text: display.replaceAll('**', ''),
          font: font,
          brush: brush,
        ).draw(page: page, bounds: Rect.fromLTWH(0, y, pageW, pageH));
        y = (retry?.bounds.bottom ?? 18) + gapAfter;
      } else {
        page = layout.page;
        y = layout.bounds.bottom + gapAfter;
        ensureSpace(14);
      }
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Uint8List docxToPdf(Uint8List bytes, String filename) {
    final text = extractTextFromDocx(bytes);
    return textToPdf(text.isEmpty ? '(Empty Word document)' : text, title: filename);
  }

  static Uint8List spreadsheetToPdf(
    Uint8List bytes,
    String filename, {
    bool landscape = true,
  }) {
    final doc = PdfDocument();
    doc.pageSettings.size = PdfPageSize.a4;
    doc.pageSettings.orientation =
        landscape ? PdfPageOrientation.landscape : PdfPageOrientation.portrait;
    doc.pageSettings.margins.all = 28;
    doc.documentInformation.title = filename;

    List<({String name, List<List<String>> rows})> sheets = [];

    if (filename.toLowerCase().endsWith('.csv')) {
      final raw = utf8.decode(bytes, allowMalformed: true);
      final rows = raw
          .split(RegExp(r'\r?\n'))
          .where((l) => l.trim().isNotEmpty)
          .map((l) => l.split(',').map((c) => c.trim()).toList())
          .toList();
      sheets.add((name: 'CSV Data', rows: rows));
    } else {
      final excel = xl.Excel.decodeBytes(bytes);
      for (final name in excel.tables.keys) {
        final table = excel.tables[name]!;
        final rows = table.rows
            .map((r) => r.map((c) => c?.value?.toString() ?? '').toList())
            .where((r) => r.any((c) => c.trim().isNotEmpty))
            .toList();
        sheets.add((name: name, rows: rows));
      }
    }

    if (sheets.isEmpty) {
      doc.pages.add();
    } else {
      for (final s in sheets) {
        final page = doc.pages.add();
        page.graphics.drawString(
          s.name,
          PdfStandardFont(PdfFontFamily.helvetica, 14, style: PdfFontStyle.bold),
          brush: PdfSolidBrush(PdfColor(15, 23, 42)),
          bounds: const Rect.fromLTWH(0, 0, 500, 22),
        );
        if (s.rows.isEmpty) continue;

        final maxCols = s.rows.fold<int>(1, (acc, r) => r.length > acc ? r.length : acc);
        final grid = PdfGrid();
        grid.columns.add(count: maxCols);
        grid.headers.add(1);
        final header = grid.headers[0];
        for (var c = 0; c < maxCols; c++) {
          header.cells[c].value = c < s.rows[0].length ? s.rows[0][c] : '';
        }
        header.style = PdfGridCellStyle(
          backgroundBrush: PdfSolidBrush(PdfColor(29, 78, 216)),
          textBrush: PdfBrushes.white,
          font: PdfStandardFont(PdfFontFamily.helvetica, 9, style: PdfFontStyle.bold),
        );

        for (var rIdx = 1; rIdx < s.rows.length; rIdx++) {
          final row = grid.rows.add();
          for (var c = 0; c < maxCols; c++) {
            row.cells[c].value = c < s.rows[rIdx].length ? s.rows[rIdx][c] : '';
          }
          if (rIdx.isEven) {
            row.style = PdfGridCellStyle(
              backgroundBrush: PdfSolidBrush(PdfColor(248, 250, 252)),
            );
          }
        }
        grid.style.cellPadding = PdfPaddings(left: 4, right: 4, top: 3, bottom: 3);
        grid.style.font = PdfStandardFont(PdfFontFamily.helvetica, 8.5);
        grid.draw(page: page, bounds: const Rect.fromLTWH(0, 28, 0, 0));
      }
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  static Uint8List pptxToPdf(Uint8List bytes, String filename) {
    final archive = ZipDecoder().decodeBytes(bytes);
    final slideEntries = archive.files
        .where((f) => RegExp(r'^ppt/slides/slide\d+\.xml$', caseSensitive: false).hasMatch(f.name))
        .toList()
      ..sort((a, b) {
        final na = int.tryParse(RegExp(r'(\d+)').firstMatch(a.name)?.group(1) ?? '0') ?? 0;
        final nb = int.tryParse(RegExp(r'(\d+)').firstMatch(b.name)?.group(1) ?? '0') ?? 0;
        return na.compareTo(nb);
      });

    if (slideEntries.isEmpty) {
      throw FormatException('No slides found inside this .pptx file.');
    }

    final doc = PdfDocument();
    doc.pageSettings.size = PdfPageSize.a4;
    doc.pageSettings.orientation = PdfPageOrientation.landscape;
    doc.pageSettings.margins.all = 0;
    final pw = PdfPageSize.a4.height;
    final ph = PdfPageSize.a4.width;

    for (var i = 0; i < slideEntries.length; i++) {
      final xmlStr = utf8.decode(slideEntries[i].content as List<int>);
      final xmlDoc = XmlDocument.parse(xmlStr);
      final paras = xmlDoc
          .findAllElements('a:p')
          .map((p) => p.findAllElements('a:t').map((t) => t.innerText).join().trim())
          .where((s) => s.isNotEmpty)
          .toList();

      final page = doc.pages.add();
      page.graphics.drawRectangle(
        brush: PdfSolidBrush(PdfColor(248, 250, 252)),
        bounds: Rect.fromLTWH(0, 0, pw, ph),
      );
      page.graphics.drawRectangle(
        brush: PdfSolidBrush(PdfColor(29, 78, 216)),
        bounds: Rect.fromLTWH(0, 0, pw, 36),
      );
      page.graphics.drawString(
        '$filename   ·   Slide ${i + 1} / ${slideEntries.length}',
        PdfStandardFont(PdfFontFamily.helvetica, 10),
        brush: PdfBrushes.white,
        bounds: Rect.fromLTWH(24, 11, pw - 48, 20),
      );

      final title = paras.isNotEmpty ? paras.first : 'Slide ${i + 1}';
      final body = paras.length > 1 ? paras.sublist(1) : <String>[];
      page.graphics.drawString(
        title.replaceAll(RegExp(r'[^\x20-\x7E]'), ' '),
        PdfStandardFont(PdfFontFamily.helvetica, 24, style: PdfFontStyle.bold),
        brush: PdfSolidBrush(PdfColor(15, 23, 42)),
        bounds: Rect.fromLTWH(32, 64, pw - 64, 90),
      );
      var y = 158.0;
      final bodyFont = PdfStandardFont(PdfFontFamily.helvetica, 13);
      for (final b in body) {
        if (y > ph - 40) break;
        final res = PdfTextElement(
          text: '• ${b.replaceAll(RegExp(r'[^\x20-\x7E]'), ' ')}',
          font: bodyFont,
          brush: PdfSolidBrush(PdfColor(51, 65, 85)),
        ).draw(page: page, bounds: Rect.fromLTWH(36, y, pw - 72, ph - y - 24));
        y = (res?.bounds.bottom ?? (y + 20)) + 10;
      }
    }

    final saved = Uint8List.fromList(doc.saveSync());
    doc.dispose();
    return saved;
  }

  /// Builds a valid OpenXML Word (.docx) archive from extracted PDF or OCR text pages.
  static Uint8List buildDocxFromPages(List<ExtractedPdfPage> pages) {
    String esc(String s) => s
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&apos;');

    final bodyXml = StringBuffer();
    for (var i = 0; i < pages.length; i++) {
      if (i > 0) {
        bodyXml.write('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
      }
      final lines = pages[i].text.split(RegExp(r'\r?\n'));
      for (final line in lines) {
        final trimmed = line.trim();
        if (trimmed.isEmpty) continue;
        bodyXml.write(
          '<w:p><w:r><w:t xml:space="preserve">${esc(trimmed)}</w:t></w:r></w:p>',
        );
      }
    }

    final documentXml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml.toString()}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>''';

    const contentTypes = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>''';

    const rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>''';

    const docRels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>''';

    final archive = Archive();
    void addText(String path, String content) {
      final data = utf8.encode(content);
      archive.addFile(ArchiveFile(path, data.length, data));
    }

    addText('[Content_Types].xml', contentTypes);
    addText('_rels/.rels', rels);
    addText('word/_rels/document.xml.rels', docRels);
    addText('word/document.xml', documentXml);

    final encoded = ZipEncoder().encode(archive);
    if (encoded == null) throw Exception('Could not generate .docx archive.');
    return Uint8List.fromList(encoded);
  }
}
