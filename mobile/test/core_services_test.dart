import 'dart:ui';

import 'package:all_office_studio/services/ai_service.dart';
import 'package:all_office_studio/services/format_utils.dart';
import 'package:all_office_studio/services/office_service.dart';
import 'package:all_office_studio/services/pdf_service.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('parsePageRanges parses and validates bounds', () {
    expect(parsePageRanges('1-3, 5, 8-10', 10), [0, 1, 2, 4, 7, 8, 9]);
    expect(() => parsePageRanges('1-12', 10), throwsFormatException);
    expect(() => parsePageRanges('abc', 10), throwsFormatException);
  });

  test('PDF create, merge, split, rotate, watermark, number, AES-256 protect & unlock', () {
    final doc1 = OfficeService.textToPdf('# Doc One\nHello world from AllOffice Studio.');
    final doc2 = OfficeService.textToPdf('# Doc Two\nSecond document page content.');

    final merged = PdfService.mergePdfs([doc1, doc2]);
    expect(PdfService.getPageCount(merged), 2);

    final extracted = PdfService.splitExtract(merged, [0]);
    expect(PdfService.getPageCount(extracted), 1);

    final rotated = PdfService.rotatePdf(merged, {0: 90});
    expect(PdfService.getPageCount(rotated), 2);

    final cropped = PdfService.cropPdf(merged, topPct: 5, rightPct: 5, bottomPct: 5, leftPct: 5);
    expect(PdfService.getPageCount(cropped), 2);

    final stamped = PdfService.watermarkPdf(
      merged,
      text: 'DRAFT',
      color: const Color(0xFF475569),
      opacity: 0.3,
      fontSize: 40,
      rotationDeg: 45,
      position: 'center',
    );
    expect(PdfService.getPageCount(stamped), 2);

    final numbered = PdfService.addPageNumbers(merged, position: 'bottom-center', format: 'page-of-total');
    expect(PdfService.getPageCount(numbered), 2);

    // AES-256 R6 encrypt + wrong password throws + right password unlocks
    final locked = PdfService.protectPdf(merged, 'Secret#2026', aes256: true);
    expect(() => PdfService.unlockPdf(locked, 'wrongpass'), throwsA(anything));
    final unlocked = PdfService.unlockPdf(locked, 'Secret#2026');
    expect(PdfService.getPageCount(unlocked), 2);

    // Text extract + DOCX roundtrip
    final pages = PdfService.extractTextByPage(merged);
    expect(pages.length, 2);
    final docx = OfficeService.buildDocxFromPages(pages);
    expect(docx.isNotEmpty, true);
    expect(OfficeService.extractTextFromDocx(docx), contains('Hello world'));
  });

  test('Local AI summary, cited Q&A, and diverse MCQ study kit', () {
    const notes =
        'Artificial intelligence helps students digitize notes faster using document scanners. '
        'Machine learning models recognize printed text reliably across many languages. '
        'Office teams must review deadlines carefully and submit quarterly reports before Friday. '
        'In conclusion, offline mobile tools keep sensitive files safe while staying fast.';

    expect(AiService.localSummarize(notes, style: 'bullets'), contains('###'));
    final answer = AiService.localAnswerQuestion(
      const [ExtractedPdfPage(pageNumber: 3, text: notes)],
      'When must teams submit reports?',
    );
    expect(answer, contains('p. 3'));

    final kit = AiService.localGenerateStudyKit(notes);
    expect(kit.flashcards.isNotEmpty, true);
    expect(kit.quiz.length, greaterThanOrEqualTo(2));
  });
}
