import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:google_mlkit_document_scanner/google_mlkit_document_scanner.dart';
import 'package:image_picker/image_picker.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/image_cv_service.dart';
import '../services/pdf_service.dart';
import '../services/storage_service.dart';
import '../widgets/shared_widgets.dart';

class _ScannedPage {
  final Uint8List rawBytes;
  Uint8List filteredBytes;
  ScanFilterId filter;
  int rotationTurns = 0;

  _ScannedPage({
    required this.rawBytes,
    required this.filteredBytes,
    this.filter = ScanFilterId.magic,
  });
}

class ScannerScreen extends StatefulWidget {
  const ScannerScreen({super.key});

  @override
  State<ScannerScreen> createState() => _ScannerScreenState();
}

class _ScannerScreenState extends State<ScannerScreen> {
  final _picker = ImagePicker();
  final _nameCtrl = TextEditingController(text: 'Scanned-Document');
  final List<_ScannedPage> _pages = [];
  int _activeIndex = 0;
  bool _idCardMode = false;
  bool _busy = false;
  String? _status;
  String? _error;
  File? _resultFile;

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  Future<void> _launchMlKitScanner() async {
    setState(() {
      _busy = true;
      _error = null;
      _status = 'Launching native ML Kit scanner...';
    });
    DocumentScanner? scanner;
    try {
      scanner = DocumentScanner(
        options: DocumentScannerOptions(
          documentFormats: {DocumentFormat.jpeg, DocumentFormat.pdf},
          pageLimit: _idCardMode ? 2 : 25,
          mode: ScannerMode.full,
          isGalleryImport: true,
        ),
      );
      final res = await scanner.scanDocument();
      final imgs = res.images ?? [];
      if (imgs.isNotEmpty) {
        final added = <_ScannedPage>[];
        for (final path in imgs) {
          final raw = await File(path).readAsBytes();
          added.add(_ScannedPage(rawBytes: raw, filteredBytes: raw, filter: ScanFilterId.original));
        }
        setState(() {
          if (_idCardMode) {
            _pages
              ..clear()
              ..addAll(added.take(2));
          } else {
            _pages.addAll(added);
          }
          _activeIndex = _pages.length - 1;
          _resultFile = null;
        });
      }
      // If ML Kit directly generated a PDF in batch mode and user prefers instant export
      final directPdf = res.pdf;
      if (!_idCardMode && imgs.isEmpty && directPdf != null) {
        final pdfBytes = await File(directPdf.uri).readAsBytes();
        final saved = await StorageService.saveOutputFile(
          bytes: pdfBytes,
          filename: '${safeFileName(_nameCtrl.text, fallback: 'Scan')}.pdf',
          toolName: 'CamScanner Studio',
        );
        setState(() => _resultFile = saved);
      }
    } catch (e) {
      setState(() => _error = 'ML Kit Scanner error: $e');
    } finally {
      await scanner?.close();
      setState(() {
        _busy = false;
        _status = null;
      });
    }
  }

  Future<void> _pickGalleryPhotos() async {
    setState(() => _error = null);
    try {
      final picked = _idCardMode
          ? [
              if (await _picker.pickImage(source: ImageSource.gallery, imageQuality: 92)
                  case final XFile f)
                f
            ]
          : await _picker.pickMultiImage(imageQuality: 92);

      if (picked.isEmpty) return;
      setState(() {
        _busy = true;
        _status = 'Applying Magic Color filter...';
      });
      for (final x in picked) {
        final raw = await x.readAsBytes();
        final enhanced = await ImageCvService.applyScanFilter(
          sourceBytes: raw,
          filter: ScanFilterId.magic,
          maxDim: 1650,
        );
        _pages.add(_ScannedPage(rawBytes: raw, filteredBytes: enhanced));
      }
      if (_idCardMode && _pages.length > 2) {
        _pages.removeRange(2, _pages.length);
      }
      setState(() {
        _activeIndex = _pages.length - 1;
        _resultFile = null;
      });
    } catch (e) {
      setState(() => _error = 'Could not load image: $e');
    } finally {
      setState(() {
        _busy = false;
        _status = null;
      });
    }
  }

  Future<void> _applyFilter(ScanFilterId filter) async {
    if (_pages.isEmpty) return;
    final page = _pages[_activeIndex];
    setState(() {
      _busy = true;
      _status = 'Applying ${filter.label}...';
    });
    try {
      final bytes = await ImageCvService.applyScanFilter(
        sourceBytes: page.rawBytes,
        filter: filter,
        rotateQuarterTurns: page.rotationTurns,
        maxDim: 1650,
      );
      setState(() {
        page.filter = filter;
        page.filteredBytes = bytes;
      });
    } finally {
      setState(() {
        _busy = false;
        _status = null;
      });
    }
  }

  Future<void> _rotateActive() async {
    if (_pages.isEmpty) return;
    final page = _pages[_activeIndex];
    page.rotationTurns = (page.rotationTurns + 1) % 4;
    await _applyFilter(page.filter);
  }

  Future<void> _exportPdf() async {
    if (_pages.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
      _status = 'Building crisp PDF...';
    });
    try {
      final pdfBytes = _idCardMode
          ? PdfService.idCardPairToA4Pdf(
              _pages[0].filteredBytes,
              _pages.length > 1 ? _pages[1].filteredBytes : null,
            )
          : PdfService.imagesToPdf(
              _pages.map((p) => p.filteredBytes).toList(),
              pageSize: 'a4',
              marginPt: 16,
            );

      final filename = _idCardMode
          ? '${safeFileName(_nameCtrl.text, fallback: 'ID-Card')}-A4.pdf'
          : '${safeFileName(_nameCtrl.text, fallback: 'Scan')}.pdf';

      final saved = await StorageService.saveOutputFile(
        bytes: pdfBytes,
        filename: filename,
        toolName: 'CamScanner Studio',
      );
      setState(() => _resultFile = saved);
    } catch (e) {
      setState(() => _error = 'Export failed: $e');
    } finally {
      setState(() {
        _busy = false;
        _status = null;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('scanner');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, icon: Icon(Icons.description_outlined), label: Text('Batch Scan')),
                ButtonSegment(value: true, icon: Icon(Icons.badge_outlined), label: Text('ID / NID (A4)')),
              ],
              selected: {_idCardMode},
              onSelectionChanged: (s) {
                setState(() {
                  _idCardMode = s.first;
                  _resultFile = null;
                });
              },
            ),
            const SizedBox(height: 16),
            if (_resultFile != null)
              ResultPanel(
                file: _resultFile!,
                title: _idCardMode ? 'ID Card Sheet Ready!' : 'Scan PDF Ready!',
                extraMeta: _idCardMode
                    ? '${_pages.length} side(s) on A4'
                    : '${_pages.length} page(s)',
                onReset: () => setState(() => _resultFile = null),
              )
            else ...[
              Row(
                children: [
                  Expanded(
                    child: FilledButton.icon(
                      onPressed: _busy ? null : _launchMlKitScanner,
                      icon: const Icon(Icons.document_scanner_rounded),
                      label: Text(_idCardMode ? 'Scan ID Card' : 'Live Scan'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _busy ? null : _pickGalleryPhotos,
                      icon: const Icon(Icons.photo_library_outlined),
                      label: Text(_idCardMode ? 'Pick Front/Back' : 'Gallery'),
                    ),
                  ),
                ],
              ),
              if (_busy) ...[
                const SizedBox(height: 14),
                LinearProgressIndicator(borderRadius: BorderRadius.circular(6)),
                if (_status != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 6),
                    child: Text(_status!, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12)),
                  ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 12),
                ErrorBanner(message: _error!),
              ],
              const SizedBox(height: 16),
              if (_pages.isEmpty)
                DropCardButton(
                  title: _idCardMode
                      ? 'Scan Front & Back of your ID / NID Card'
                      : 'Tap Live Scan for Google ML Kit CamScanner',
                  subtitle: _idCardMode
                      ? 'Places both sides cleanly on one printable A4 sheet with cut guides'
                      : 'Automatic edge tracking, glare removal & multi-page PDF export',
                  icon: _idCardMode ? Icons.badge_rounded : Icons.camera_alt_rounded,
                  color: tool.color,
                  onTap: _launchMlKitScanner,
                )
              else ...[
                Card(
                  clipBehavior: Clip.antiAlias,
                  child: Column(
                    children: [
                      Container(
                        height: 330,
                        width: double.infinity,
                        color: Colors.black12,
                        child: Image.memory(
                          _pages[_activeIndex].filteredBytes,
                          fit: BoxFit.contain,
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        child: Row(
                          children: [
                            Text(
                              _idCardMode
                                  ? (_activeIndex == 0 ? 'Front Side' : 'Back Side')
                                  : 'Page ${_activeIndex + 1} of ${_pages.length}',
                              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13),
                            ),
                            const Spacer(),
                            IconButton(
                              tooltip: 'Rotate 90°',
                              onPressed: _busy ? null : _rotateActive,
                              icon: const Icon(Icons.rotate_right_rounded),
                            ),
                            IconButton(
                              tooltip: 'Remove page',
                              onPressed: _busy
                                  ? null
                                  : () {
                                      setState(() {
                                        _pages.removeAt(_activeIndex);
                                        if (_activeIndex >= _pages.length && _pages.isNotEmpty) {
                                          _activeIndex = _pages.length - 1;
                                        }
                                      });
                                    },
                              icon: const Icon(Icons.delete_outline_rounded, color: Color(0xFFE11D48)),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  height: 82,
                  child: ListView.separated(
                    scrollDirection: Axis.horizontal,
                    itemCount: _pages.length,
                    separatorBuilder: (_, __) => const SizedBox(width: 8),
                    itemBuilder: (_, idx) {
                      final active = idx == _activeIndex;
                      return GestureDetector(
                        onTap: () => setState(() => _activeIndex = idx),
                        child: Container(
                          width: 64,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(
                              color: active ? tool.color : Colors.grey.withValues(alpha: 0.3),
                              width: active ? 2.5 : 1,
                            ),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Image.memory(_pages[idx].filteredBytes, fit: BoxFit.cover),
                        ),
                      );
                    },
                  ),
                ),
                const SizedBox(height: 14),
                const Text('Scan Filter', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: ScanFilterId.values.map((f) {
                    return ChoiceChip(
                      label: Text(f.label),
                      selected: _pages[_activeIndex].filter == f,
                      onSelected: _busy ? null : (_) => _applyFilter(f),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 16),
                TextField(
                  controller: _nameCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Output PDF Name',
                    prefixIcon: Icon(Icons.drive_file_rename_outline_rounded),
                  ),
                ),
                const SizedBox(height: 14),
                FilledButton.icon(
                  onPressed: _busy ? null : _exportPdf,
                  icon: const Icon(Icons.picture_as_pdf_rounded),
                  label: Text(_idCardMode
                      ? 'Export A4 ID Card Sheet PDF'
                      : 'Export ${_pages.length}-Page PDF'),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}
