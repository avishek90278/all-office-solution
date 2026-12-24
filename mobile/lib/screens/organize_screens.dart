import 'dart:io';

import 'package:flutter/material.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/pdf_service.dart';
import '../services/storage_service.dart';
import '../widgets/shared_widgets.dart';

class MergeScreen extends StatefulWidget {
  const MergeScreen({super.key});
  @override
  State<MergeScreen> createState() => _MergeScreenState();
}

class _MergeScreenState extends State<MergeScreen> {
  final List<File> _files = [];
  final _nameCtrl = TextEditingController(text: 'merged-document');
  bool _busy = false;
  String? _error;
  File? _result;

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    final picked = await PickerHelper.pickMultipleFiles(allowedExtensions: ['pdf']);
    if (picked.isNotEmpty) setState(() => _files.addAll(picked));
  }

  Future<void> _merge() async {
    if (_files.length < 2) {
      setState(() => _error = 'Pick at least 2 PDF files.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final bytesList = await Future.wait(_files.map((f) => f.readAsBytes()));
      final merged = PdfService.mergePdfs(bytesList);
      final saved = await StorageService.saveOutputFile(
        bytes: merged,
        filename: '${safeFileName(_nameCtrl.text, fallback: 'merged')}.pdf',
        toolName: 'Merge PDF',
      );
      setState(() => _result = saved);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('merge');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            if (_result != null)
              ResultPanel(
                file: _result!,
                title: 'PDFs Merged!',
                originalSizeBytes: _files.fold<int>(0, (s, f) => s + f.lengthSync()),
                onReset: () => setState(() {
                  _files.clear();
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: 'Add PDF files to merge',
                subtitle: 'Drag handles or arrows to reorder before merging',
                icon: Icons.layers_rounded,
                color: tool.color,
                onTap: _add,
              ),
              const SizedBox(height: 12),
              ...List.generate(_files.length, (i) {
                final f = _files[i];
                return Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: CircleAvatar(
                      radius: 14,
                      backgroundColor: tool.color.withValues(alpha: 0.14),
                      child: Text('${i + 1}', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: tool.color)),
                    ),
                    title: Text(f.uri.pathSegments.last, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(formatBytes(f.lengthSync())),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          icon: const Icon(Icons.arrow_upward_rounded, size: 18),
                          onPressed: i == 0
                              ? null
                              : () => setState(() {
                                    final item = _files.removeAt(i);
                                    _files.insert(i - 1, item);
                                  }),
                        ),
                        IconButton(
                          icon: const Icon(Icons.close_rounded, size: 18),
                          onPressed: () => setState(() => _files.removeAt(i)),
                        ),
                      ],
                    ),
                  ),
                );
              }),
              if (_files.isNotEmpty) ...[
                const SizedBox(height: 10),
                TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Output Filename')),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: _busy ? null : _merge,
                  icon: _busy
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                      : const Icon(Icons.layers_rounded),
                  label: Text('Merge ${_files.length} PDFs'),
                ),
              ],
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class SplitScreen extends StatefulWidget {
  const SplitScreen({super.key});
  @override
  State<SplitScreen> createState() => _SplitScreenState();
}

class _SplitScreenState extends State<SplitScreen> {
  File? _file;
  int _pageCount = 0;
  final _rangeCtrl = TextEditingController(text: '1-2');
  bool _zipMode = false;
  bool _busy = false;
  String? _error;
  File? _result;

  @override
  void dispose() {
    _rangeCtrl.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
    if (f == null) return;
    try {
      final bytes = await f.readAsBytes();
      final count = PdfService.getPageCount(bytes);
      setState(() {
        _file = f;
        _pageCount = count;
        _rangeCtrl.text = count > 1 ? '1-${count > 2 ? 2 : count}' : '1';
        _error = null;
      });
    } catch (e) {
      setState(() => _error = 'Could not read PDF: $e');
    }
  }

  Future<void> _split() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final bytes = await _file!.readAsBytes();
      final indices = parsePageRanges(_rangeCtrl.text, _pageCount);
      final base = safeFileName(stripExtension(_file!.uri.pathSegments.last));
      final outBytes = _zipMode
          ? PdfService.splitToZip(bytes, indices, base)
          : PdfService.splitExtract(bytes, indices);
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: _zipMode ? '$base-split.zip' : '$base-extracted.pdf',
        toolName: 'Split PDF',
      );
      setState(() => _result = saved);
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('FormatException: ', ''));
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('split');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            if (_result != null)
              ResultPanel(
                file: _result!,
                title: 'Split Complete!',
                originalSizeBytes: _file?.lengthSync(),
                onReset: () => setState(() {
                  _file = null;
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: _file != null ? '${_file!.uri.pathSegments.last} ($_pageCount pages)' : 'Select PDF to split',
                subtitle: 'Extract ranges or export each page as a ZIP',
                icon: Icons.content_cut_rounded,
                color: tool.color,
                onTap: _pick,
              ),
              if (_file != null) ...[
                const SizedBox(height: 14),
                SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(value: false, label: Text('Single PDF')),
                    ButtonSegment(value: true, label: Text('ZIP of Pages')),
                  ],
                  selected: {_zipMode},
                  onSelectionChanged: (s) => setState(() => _zipMode = s.first),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _rangeCtrl,
                  decoration: InputDecoration(
                    labelText: 'Pages / Ranges (1–$_pageCount)',
                    hintText: 'e.g. 1-3, 5',
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children: [
                    ActionChip(
                      label: const Text('All'),
                      onPressed: () => setState(() => _rangeCtrl.text = '1-$_pageCount'),
                    ),
                    ActionChip(
                      label: const Text('Odd'),
                      onPressed: () => setState(() => _rangeCtrl.text = [
                            for (var i = 1; i <= _pageCount; i += 2) '$i'
                          ].join(', ')),
                    ),
                    ActionChip(
                      label: const Text('Even'),
                      onPressed: () => setState(() => _rangeCtrl.text = [
                            for (var i = 2; i <= _pageCount; i += 2) '$i'
                          ].join(', ')),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                FilledButton.icon(
                  onPressed: _busy ? null : _split,
                  icon: const Icon(Icons.content_cut_rounded),
                  label: Text(_zipMode ? 'Split into ZIP' : 'Extract Pages'),
                ),
              ],
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class OrganizeScreen extends StatefulWidget {
  const OrganizeScreen({super.key});
  @override
  State<OrganizeScreen> createState() => _OrganizeScreenState();
}

class _OrganizeScreenState extends State<OrganizeScreen> {
  File? _file;
  final List<OrganizePageSpec> _specs = [];
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _pick() async {
    final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
    if (f == null) return;
    try {
      final count = PdfService.getPageCount(await f.readAsBytes());
      setState(() {
        _file = f;
        _specs
          ..clear()
          ..addAll(List.generate(count, (i) => OrganizePageSpec(sourceIndex: i)));
        _error = null;
      });
    } catch (e) {
      setState(() => _error = 'Could not load PDF: $e');
    }
  }

  Future<void> _save() async {
    if (_file == null || _specs.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final outBytes = PdfService.organizePdf(await _file!.readAsBytes(), _specs);
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-organized.pdf',
        toolName: 'Organize PDF',
      );
      setState(() => _result = saved);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('organize');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            if (_result != null)
              ResultPanel(
                file: _result!,
                title: 'PDF Reorganized!',
                extraMeta: '${_specs.length} pages',
                onReset: () => setState(() {
                  _file = null;
                  _specs.clear();
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to organize',
                subtitle: 'Reorder, rotate, duplicate, delete or add blank pages',
                icon: Icons.grid_view_rounded,
                color: tool.color,
                onTap: _pick,
              ),
              if (_specs.isNotEmpty) ...[
                const SizedBox(height: 12),
                Row(
                  children: [
                    Text('${_specs.length} pages', style: const TextStyle(fontWeight: FontWeight.w600)),
                    const Spacer(),
                    TextButton.icon(
                      onPressed: () => setState(() => _specs.add(const OrganizePageSpec(sourceIndex: -1))),
                      icon: const Icon(Icons.add_box_outlined, size: 17),
                      label: const Text('Add Blank'),
                    ),
                  ],
                ),
                ...List.generate(_specs.length, (i) {
                  final s = _specs[i];
                  return Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      title: Text(s.sourceIndex == -1 ? 'Blank Page' : 'Page ${s.sourceIndex + 1}'),
                      subtitle: Text('Position #${i + 1}${s.rotation != 0 ? ' · Rotated ${s.rotation}°' : ''}'),
                      trailing: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            icon: const Icon(Icons.arrow_upward_rounded, size: 18),
                            onPressed: i == 0
                                ? null
                                : () => setState(() {
                                      final item = _specs.removeAt(i);
                                      _specs.insert(i - 1, item);
                                    }),
                          ),
                          IconButton(
                            icon: const Icon(Icons.rotate_right_rounded, size: 18),
                            onPressed: () => setState(() {
                              _specs[i] = OrganizePageSpec(
                                sourceIndex: s.sourceIndex,
                                rotation: (s.rotation + 90) % 360,
                              );
                            }),
                          ),
                          IconButton(
                            icon: const Icon(Icons.copy_rounded, size: 17),
                            onPressed: () => setState(() => _specs.insert(i + 1, s)),
                          ),
                          IconButton(
                            icon: const Icon(Icons.delete_outline_rounded, size: 18, color: Color(0xFFE11D48)),
                            onPressed: () => setState(() => _specs.removeAt(i)),
                          ),
                        ],
                      ),
                    ),
                  );
                }),
                const SizedBox(height: 10),
                FilledButton.icon(
                  onPressed: _busy ? null : _save,
                  icon: const Icon(Icons.save_rounded),
                  label: const Text('Save Organized PDF'),
                ),
              ],
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class CompressScreen extends StatefulWidget {
  const CompressScreen({super.key});
  @override
  State<CompressScreen> createState() => _CompressScreenState();
}

class _CompressScreenState extends State<CompressScreen> {
  File? _file;
  String _level = 'balanced';
  bool _busy = false;
  double _progress = 0;
  String? _error;
  File? _result;

  Future<void> _compress() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _progress = 0.05;
      _error = null;
    });
    try {
      final raw = await _file!.readAsBytes();
      final outBytes = switch (_level) {
        'lossless' => PdfService.compressLossless(raw),
        'strong' => await PdfService.compressRaster(raw, dpiScale: 1.15, quality: 58, onProgress: (p) => setState(() => _progress = p)),
        'extreme' => await PdfService.compressRaster(raw, dpiScale: 0.9, quality: 44, onProgress: (p) => setState(() => _progress = p)),
        _ => await PdfService.compressRaster(raw, dpiScale: 1.4, quality: 72, onProgress: (p) => setState(() => _progress = p)),
      };
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-compressed.pdf',
        toolName: 'Compress PDF',
      );
      setState(() => _result = saved);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('compress');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            if (_result != null)
              ResultPanel(
                file: _result!,
                title: 'PDF Compressed!',
                originalSizeBytes: _file?.lengthSync(),
                extraMeta: _level.toUpperCase(),
                onReset: () => setState(() {
                  _file = null;
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: _file != null ? '${_file!.uri.pathSegments.last} (${formatBytes(_file!.lengthSync())})' : 'Select PDF to compress',
                subtitle: 'Shrinks file size while choosing the smallest output',
                icon: Icons.compress_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: const [
                  ('lossless', 'Lossless'),
                  ('balanced', 'Balanced'),
                  ('strong', 'Strong'),
                  ('extreme', 'Extreme'),
                ].map((opt) => ChoiceChip(
                      label: Text(opt.$2),
                      selected: _level == opt.$1,
                      onSelected: (_) => setState(() => _level = opt.$1),
                    )).toList(),
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _compress,
                icon: const Icon(Icons.compress_rounded),
                label: Text(_busy ? 'Compressing (${(_progress * 100).round()}%)...' : 'Compress PDF'),
              ),
              if (_busy) ...[
                const SizedBox(height: 10),
                LinearProgressIndicator(value: _progress, borderRadius: BorderRadius.circular(6)),
              ],
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class RepairScreen extends StatefulWidget {
  const RepairScreen({super.key});
  @override
  State<RepairScreen> createState() => _RepairScreenState();
}

class _RepairScreenState extends State<RepairScreen> {
  File? _file;
  bool _busy = false;
  String? _error;
  File? _result;
  String? _meta;

  Future<void> _repair() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = PdfService.repairPdf(await _file!.readAsBytes());
      final saved = await StorageService.saveOutputFile(
        bytes: res.bytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-repaired.pdf',
        toolName: 'Repair PDF',
      );
      setState(() {
        _result = saved;
        _meta = 'Recovered ${res.recovered}/${res.total} pages';
      });
    } catch (e) {
      setState(() => _error = 'Repair failed: $e');
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('repair');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            if (_result != null)
              ResultPanel(
                file: _result!,
                title: 'PDF Repaired!',
                originalSizeBytes: _file?.lengthSync(),
                extraMeta: _meta,
                onReset: () => setState(() {
                  _file = null;
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select damaged PDF',
                subtitle: 'Rebuilds page structure & skips corrupted objects',
                icon: Icons.build_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _repair,
                icon: const Icon(Icons.build_rounded),
                label: Text(_busy ? 'Repairing...' : 'Repair PDF'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}
