import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/storage_service.dart';
import '../state/app_state.dart';

class PickerHelper {
  static Future<File?> pickSingleFile({List<String>? allowedExtensions}) async {
    final list = await FilePicker.pickFiles(
      type: allowedExtensions != null && allowedExtensions.isNotEmpty
          ? FileType.custom
          : FileType.any,
      allowedExtensions: allowedExtensions,
    );
    if (list.isEmpty) return null;
    final pf = list.first;
    final path = pf.path;
    if (path == null) return null;
    return File(path);
  }

  static Future<List<File>> pickMultipleFiles({List<String>? allowedExtensions}) async {
    final list = await FilePicker.pickFiles(
      type: allowedExtensions != null && allowedExtensions.isNotEmpty
          ? FileType.custom
          : FileType.any,
      allowedExtensions: allowedExtensions,
    );
    return list.where((f) => f.path != null).map((f) => File(f.path!)).toList();
  }
}

class ToolScaffold extends StatelessWidget {
  final ToolItem tool;
  final Widget body;
  final List<Widget>? actions;

  const ToolScaffold({
    super.key,
    required this.tool,
    required this.body,
    this.actions,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Scaffold(
      appBar: AppBar(
        title: Text(tool.shortName),
        actions: [
          ...?actions,
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: Chip(
              visualDensity: VisualDensity.compact,
              side: BorderSide.none,
              backgroundColor: tool.isHybridAi
                  ? (isDark ? const Color(0xFF1E3A8A).withValues(alpha: 0.4) : const Color(0xFFEFF6FF))
                  : (isDark ? const Color(0xFF064E3B).withValues(alpha: 0.4) : const Color(0xFFECFDF5)),
              avatar: Icon(
                tool.isHybridAi ? Icons.auto_awesome_rounded : Icons.verified_user_rounded,
                size: 14,
                color: tool.isHybridAi ? const Color(0xFF2563EB) : const Color(0xFF059669),
              ),
              label: Text(
                tool.isHybridAi ? 'Hybrid AI' : 'Offline',
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: tool.isHybridAi
                      ? (isDark ? const Color(0xFF93C5FD) : const Color(0xFF1D4ED8))
                      : (isDark ? const Color(0xFF6EE7B7) : const Color(0xFF047857)),
                ),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(child: body),
    );
  }
}

class ToolHeaderBanner extends StatelessWidget {
  final ToolItem tool;
  const ToolHeaderBanner({super.key, required this.tool});

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).textTheme.bodyMedium?.color?.withValues(alpha: 0.72);
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: tool.color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Icon(tool.icon, color: tool.color, size: 26),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                tool.name,
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -0.3),
              ),
              const SizedBox(height: 4),
              Text(
                tool.description,
                style: TextStyle(fontSize: 13, height: 1.4, color: muted),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class DropCardButton extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const DropCardButton({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 20),
        decoration: BoxDecoration(
          color: Theme.of(context).cardTheme.color,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: color.withValues(alpha: 0.45),
            width: 1.5,
          ),
        ),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: color.withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: Icon(icon, size: 30, color: color),
            ),
            const SizedBox(height: 12),
            Text(title, textAlign: TextAlign.center, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
            const SizedBox(height: 4),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12.5, color: Theme.of(context).textTheme.bodySmall?.color?.withValues(alpha: 0.7)),
            ),
          ],
        ),
      ),
    );
  }
}

class ErrorBanner extends StatelessWidget {
  final String message;
  const ErrorBanner({super.key, required this.message});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF4C0519).withValues(alpha: 0.5) : const Color(0xFFFFF1F2),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: isDark ? const Color(0xFF9F1239) : const Color(0xFFFECDD3)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline_rounded, color: Color(0xFFE11D48), size: 18),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontSize: 13,
                color: isDark ? const Color(0xFFFDA4AF) : const Color(0xFF9F1239),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class ResultPanel extends StatelessWidget {
  final File file;
  final String title;
  final int? originalSizeBytes;
  final String? extraMeta;
  final VoidCallback onReset;

  const ResultPanel({
    super.key,
    required this.file,
    this.title = 'Ready to share & open!',
    this.originalSizeBytes,
    this.extraMeta,
    required this.onReset,
  });

  @override
  Widget build(BuildContext context) {
    final sizeBytes = file.existsSync() ? file.lengthSync() : 0;
    final savings = originalSizeBytes != null && originalSizeBytes! > 0
        ? calcSavingsPercent(originalSizeBytes!, sizeBytes)
        : null;
    final name = file.uri.pathSegments.last;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(22),
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: const Color(0xFF059669).withValues(alpha: 0.12),
                shape: BoxShape.circle,
              ),
              child: const Icon(Icons.check_circle_rounded, color: Color(0xFF059669), size: 38),
            ),
            const SizedBox(height: 14),
            Text(title, style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Text(
              name,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              alignment: WrapAlignment.center,
              children: [
                if (originalSizeBytes != null)
                  _MetaPill(label: 'Before: ${formatBytes(originalSizeBytes!)}'),
                _MetaPill(label: 'Saved: ${formatBytes(sizeBytes)}'),
                if (savings != null && savings > 0)
                  _MetaPill(label: '-$savings%', highlight: true),
                if (extraMeta != null) _MetaPill(label: extraMeta!),
              ],
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => StorageService.openFile(file),
                    icon: const Icon(Icons.open_in_new_rounded, size: 18),
                    label: const Text('Open'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => StorageService.shareFile(file),
                    icon: const Icon(Icons.share_rounded, size: 18),
                    label: const Text('Share'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            TextButton.icon(
              onPressed: () {
                AppStateScope.of(context).refreshRecentFiles();
                onReset();
              },
              icon: const Icon(Icons.refresh_rounded, size: 16),
              label: const Text('Process another file'),
            ),
          ],
        ),
      ),
    );
  }
}

class _MetaPill extends StatelessWidget {
  final String label;
  final bool highlight;
  const _MetaPill({required this.label, this.highlight = false});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: highlight
            ? const Color(0xFF059669).withValues(alpha: 0.14)
            : (isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9)),
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: highlight ? const Color(0xFF059669) : null,
        ),
      ),
    );
  }
}
