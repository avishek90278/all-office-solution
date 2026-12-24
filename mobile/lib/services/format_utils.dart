import 'dart:math';

String formatBytes(int bytes) {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  final idx = min((log(bytes) / log(1024)).floor(), units.length - 1);
  final value = bytes / pow(1024, idx);
  return '${value >= 10 || idx == 0 ? value.toStringAsFixed(0) : value.toStringAsFixed(2)} ${units[idx]}';
}

int calcSavingsPercent(int beforeBytes, int afterBytes) {
  if (beforeBytes <= 0) return 0;
  return (((beforeBytes - afterBytes) / beforeBytes) * 100).round();
}

String stripExtension(String filename) {
  final dot = filename.lastIndexOf('.');
  return dot > 0 ? filename.substring(0, dot) : filename;
}

String safeFileName(String name, {String fallback = 'document'}) {
  final cleaned = name
      .trim()
      .replaceAll(RegExp(r'[<>:"/\\|?*\x00-\x1F]+'), '_')
      .replaceAll(RegExp(r'\s+'), '-')
      .replaceAll(RegExp(r'_+'), '_');
  if (cleaned.isEmpty) return fallback;
  return cleaned.length > 90 ? cleaned.substring(0, 90) : cleaned;
}

List<int> parsePageRanges(
  String input,
  int totalPages, {
  bool preserveOrder = false,
  bool deduplicate = true,
}) {
  final trimmed = input.trim();
  if (trimmed.isEmpty) {
    throw FormatException('Enter page numbers or ranges (e.g., 1-3, 5).');
  }

  final tokens = trimmed.split(RegExp(r'[,;\s]+')).where((t) => t.isNotEmpty);
  final result = <int>[];
  final seen = <int>{};

  void addPage(int p) {
    if (p < 1 || p > totalPages) {
      throw FormatException('Page $p is out of bounds (1–$totalPages).');
    }
    final z = p - 1;
    if (deduplicate) {
      if (seen.add(z)) result.add(z);
    } else {
      result.add(z);
    }
  }

  for (final token in tokens) {
    final rangeMatch = RegExp(r'^(\d+)-(\d+)$').firstMatch(token);
    if (rangeMatch != null) {
      final start = int.parse(rangeMatch.group(1)!);
      final end = int.parse(rangeMatch.group(2)!);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw FormatException('Range "$token" is out of bounds (1–$totalPages).');
      }
      if (start <= end) {
        for (var p = start; p <= end; p++) {
          addPage(p);
        }
      } else {
        for (var p = start; p >= end; p--) {
          addPage(p);
        }
      }
    } else if (RegExp(r'^\d+$').hasMatch(token)) {
      addPage(int.parse(token));
    } else {
      throw FormatException('Invalid token "$token". Use numbers like 1-3, 5.');
    }
  }

  if (result.isEmpty) {
    throw FormatException('No valid pages matched your selection.');
  }
  if (!preserveOrder) {
    result.sort();
  }
  return result;
}

String timeAgo(int timestampMs) {
  final diff = max(0, (DateTime.now().millisecondsSinceEpoch - timestampMs) ~/ 1000);
  if (diff < 60) return 'just now';
  final mins = diff ~/ 60;
  if (mins < 60) return '${mins}m ago';
  final hrs = mins ~/ 60;
  if (hrs < 24) return '${hrs}h ago';
  return '${hrs ~/ 24}d ago';
}
