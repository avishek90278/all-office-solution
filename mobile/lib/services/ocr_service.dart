import 'dart:io';
import 'dart:typed_data';

import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import 'pdf_service.dart';

class OcrService {
  static Future<String> recognizeImageFile(
    File file, {
    TextRecognitionScript script = TextRecognitionScript.latin,
  }) async {
    final recognizer = TextRecognizer(script: script);
    try {
      final input = InputImage.fromFile(file);
      final recognized = await recognizer.processImage(input);
      return recognized.text.trim();
    } finally {
      await recognizer.close();
    }
  }

  static Future<({
    List<({int pageNumber, String text, Uint8List imageBytes})> pages,
    String fullText,
  })> recognizePdfBytes(
    Uint8List pdfBytes, {
    TextRecognitionScript script = TextRecognitionScript.latin,
    int maxPages = 15,
    void Function(String status, double progress)? onProgress,
  }) async {
    onProgress?.call('Rendering PDF pages...', 0.1);
    final images = await PdfService.renderPagesToImages(
      pdfBytes,
      scale: 1.8,
      asPng: false,
      quality: 88,
      maxPages: maxPages,
      onProgress: (p) => onProgress?.call('Rendering pages (${(p * 100).round()}%)...', p * 0.4),
    );

    final tmpDir = await getTemporaryDirectory();
    final recognizer = TextRecognizer(script: script);
    final pages = <({int pageNumber, String text, Uint8List imageBytes})>[];

    try {
      for (var i = 0; i < images.length; i++) {
        onProgress?.call(
          'Scanning page ${i + 1} of ${images.length}...',
          0.4 + ((i + 1) / images.length) * 0.6,
        );
        final tmpFile = File(p.join(tmpDir.path, 'ocr_tmp_${DateTime.now().microsecondsSinceEpoch}_$i.jpg'));
        await tmpFile.writeAsBytes(images[i]);
        final input = InputImage.fromFile(tmpFile);
        final result = await recognizer.processImage(input);
        pages.add((pageNumber: i + 1, text: result.text.trim(), imageBytes: images[i]));
        await tmpFile.delete().catchError((_) => tmpFile);
      }
    } finally {
      await recognizer.close();
    }

    final fullText = pages
        .map((pg) => pages.length > 1 ? '--- Page ${pg.pageNumber} ---\n${pg.text}' : pg.text)
        .join('\n\n');
    return (pages: pages, fullText: fullText);
  }
}
