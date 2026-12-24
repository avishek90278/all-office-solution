import 'dart:isolate';
import 'dart:math';
import 'dart:typed_data';
import 'package:image/image.dart' as img;

enum ScanFilterId { magic, bw, lighten, grayscale, sharpen, original }

extension ScanFilterMeta on ScanFilterId {
  String get label => switch (this) {
        ScanFilterId.magic => 'Magic Color',
        ScanFilterId.bw => 'B&W Crisp',
        ScanFilterId.lighten => 'Lighten',
        ScanFilterId.grayscale => 'Grayscale',
        ScanFilterId.sharpen => 'Sharpen',
        ScanFilterId.original => 'Original',
      };
}

class ImageCvService {
  static Future<Uint8List> applyScanFilter({
    required Uint8List sourceBytes,
    required ScanFilterId filter,
    int brightness = 0, // -40..40
    int contrast = 0, // -40..40
    int rotateQuarterTurns = 0,
    int maxDim = 1800,
    int jpegQuality = 88,
  }) async {
    return Isolate.run(() {
      var decoded = img.decodeImage(sourceBytes);
      if (decoded == null) {
        throw Exception('Could not decode image.');
      }

      decoded = img.bakeOrientation(decoded);

      if (rotateQuarterTurns % 4 != 0) {
        decoded = img.copyRotate(decoded, angle: (rotateQuarterTurns % 4) * 90);
      }

      if (max(decoded.width, decoded.height) > maxDim) {
        if (decoded.width >= decoded.height) {
          decoded = img.copyResize(decoded, width: maxDim);
        } else {
          decoded = img.copyResize(decoded, height: maxDim);
        }
      }

      final w = decoded.width;
      final h = decoded.height;

      if (filter == ScanFilterId.magic ||
          filter == ScanFilterId.bw ||
          filter == ScanFilterId.lighten) {
        // Build integral image of luminance for O(1) shadow removal & adaptive thresholding
        final stride = w + 1;
        final ii = Float64List((w + 1) * (h + 1));
        for (var y = 0; y < h; y++) {
          var rowSum = 0.0;
          final base = (y + 1) * stride;
          final prev = y * stride;
          for (var x = 0; x < w; x++) {
            final p = decoded.getPixel(x, y);
            final lum = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
            rowSum += lum;
            ii[base + x + 1] = ii[prev + x + 1] + rowSum;
          }
        }
        final radius = max(12, min(42, (min(w, h) * 0.045).round()));

        double localMean(int x, int y) {
          final x0 = max(0, x - radius);
          final y0 = max(0, y - radius);
          final x1 = min(w, x + radius + 1);
          final y1 = min(h, y + radius + 1);
          final area = (x1 - x0) * (y1 - y0);
          final sum = ii[y1 * stride + x1] -
              ii[y0 * stride + x1] -
              ii[y1 * stride + x0] +
              ii[y0 * stride + x0];
          return sum / (area == 0 ? 1 : area);
        }

        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            final p = decoded.getPixel(x, y);
            final r = p.r.toDouble();
            final g = p.g.toDouble();
            final b = p.b.toDouble();
            final mean = max(36.0, localMean(x, y));

            if (filter == ScanFilterId.bw) {
              final lum = 0.299 * r + 0.587 * g + 0.114 * b;
              final v = lum < (mean * 0.88 - 4) ? 14 : 255;
              p.setRgb(v, v, v);
            } else if (filter == ScanFilterId.lighten) {
              final gain = min(2.2, 244.0 / mean);
              p.setRgb(
                _clamp(r * gain * 1.02),
                _clamp(g * gain * 1.02),
                _clamp(b * gain * 1.02),
              );
            } else {
              // Magic Color: flatten shadows + preserve colorful stamps/ink
              final scale = min(2.4, 245.0 / mean);
              double push(double v) {
                final xNorm = _clamp(v) / 255.0;
                if (xNorm > 0.88) return 255.0;
                return _clamp((xNorm - 0.5) * 1.28 * 255.0 + 132.0).toDouble();
              }
              final nr = push(r * scale);
              final ng = push(g * scale);
              final nb = push(b * scale);
              final nl = 0.299 * nr + 0.587 * ng + 0.114 * nb;
              const sat = 1.18;
              p.setRgb(
                _clamp(nl + (nr - nl) * sat),
                _clamp(nl + (ng - nl) * sat),
                _clamp(nl + (nb - nl) * sat),
              );
            }
          }
        }
      } else if (filter == ScanFilterId.grayscale) {
        decoded = img.grayscale(decoded);
        decoded = img.adjustColor(decoded, contrast: 1.18, brightness: 1.05);
      } else if (filter == ScanFilterId.sharpen) {
        decoded = img.convolution(
          decoded,
          filter: [0, -1, 0, -1, 5, -1, 0, -1, 0],
          div: 1,
        );
      }

      if (brightness != 0 || contrast != 0) {
        decoded = img.adjustColor(
          decoded,
          brightness: (1.0 + brightness / 100.0).clamp(0.4, 1.8),
          contrast: (1.0 + contrast / 75.0).clamp(0.4, 2.0),
        );
      }

      return Uint8List.fromList(img.encodeJpg(decoded, quality: jpegQuality));
    });
  }

  static Future<({Uint8List bytes, int width, int height})> compressAndResize({
    required Uint8List sourceBytes,
    int? targetWidth,
    int? targetHeight,
    String format = 'jpg', // 'jpg' | 'png'
    int quality = 82,
    int targetKb = 0,
  }) async {
    return Isolate.run(() {
      var decoded = img.decodeImage(sourceBytes);
      if (decoded == null) {
        throw Exception('Could not decode image.');
      }
      decoded = img.bakeOrientation(decoded);

      final outW = (targetWidth != null && targetWidth > 0) ? targetWidth : decoded.width;
      final outH = (targetHeight != null && targetHeight > 0)
          ? targetHeight
          : ((decoded.height / max(1, decoded.width)) * outW).round();

      // Cover-crop if aspect ratio changes significantly (portal presets like 300x300, 300x80)
      final srcRatio = decoded.width / max(1, decoded.height);
      final dstRatio = outW / max(1, outH);
      if ((srcRatio - dstRatio).abs() > 0.08 && targetWidth != null && targetHeight != null) {
        int sx = 0, sy = 0, sw = decoded.width, sh = decoded.height;
        if (srcRatio > dstRatio) {
          sw = (decoded.height * dstRatio).round();
          sx = ((decoded.width - sw) / 2).round();
        } else {
          sh = (decoded.width / dstRatio).round();
          sy = ((decoded.height - sh) / 2).round();
        }
        decoded = img.copyCrop(decoded, x: sx, y: sy, width: sw, height: sh);
      }

      decoded = img.copyResize(decoded, width: outW, height: outH);

      if (format == 'png') {
        return (
          bytes: Uint8List.fromList(img.encodePng(decoded)),
          width: decoded.width,
          height: decoded.height,
        );
      }

      if (targetKb > 0) {
        var lo = 10;
        var hi = 96;
        var best = Uint8List.fromList(img.encodeJpg(decoded, quality: lo));
        for (var i = 0; i < 8; i++) {
          final mid = (lo + hi) ~/ 2;
          final candidate = Uint8List.fromList(img.encodeJpg(decoded, quality: mid));
          if (candidate.length <= targetKb * 1024) {
            best = candidate;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        return (bytes: best, width: decoded.width, height: decoded.height);
      }

      return (
        bytes: Uint8List.fromList(img.encodeJpg(decoded, quality: quality.clamp(10, 98))),
        width: decoded.width,
        height: decoded.height,
      );
    });
  }

  static int _clamp(double v) => v < 0 ? 0 : (v > 255 ? 255 : v.round());
}
