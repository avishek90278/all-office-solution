import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/ocr_service.dart';
import '../services/office_service.dart';
import '../services/pdf_service.dart';
import '../services/storage_service.dart';
import '../widgets/shared_widgets.dart';

class ImgToPdfScreen extends StatefulWidget {
  const ImgToPdfScreen({super.key});
  @override
  State<ImgToPdfScreen> createState() => _ImgToPdfScreenState();
}

class _ImgToPdfScreenState extends State<ImgToPdfScreen> {
  final _picker = ImagePicker();
  final List<XFile> _images = [];
  String _pageSize = 'a4';
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _pick() async {
    final list = await _picker.pickMultiImage(imageQuality: 90);
    if (list.isNotEmpty) setState(() => _images.addAll(list));
  }

  Future<void> _convert() async {
    if (_images.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final bytesList = await Future.wait(_images.map((x) => x.readAsBytes()));
      final pdfBytes = PdfService.imagesToPdf(bytesList, pageSize: _pageSize, marginPt: 16);
      final saved = await StorageService.saveOutputFile(
        bytes: pdfBytes,
        filename: 'images-${DateTime.now().millisecondsSinceEpoch}.pdf',
        toolName: 'Images to PDF',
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
    final tool = getToolById('img-to-pdf');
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
              ResultPanel(file: _result!, title: 'Images Converted!', extraMeta: '${_images.length} pages', onReset: () => setState(() { _images.clear(); _result = null; }))
            else ...[
              DropCardButton(
                title: 'Pick JPG, PNG or WebP images',
                subtitle: '${_images.length} image(s) selected',
                icon: Icons.photo_library_rounded,
                color: tool.color,
                onTap: _pick,
              ),
              const SizedBox(height: 12),
              SegmentedButton<String>(
                segments: const [
                  ButtonSegment(value: 'a4', label: Text('A4')),
                  ButtonSegment(value: 'letter', label: Text('Letter')),
                  ButtonSegment(value: 'fit', label: Text('Fit')),
                ],
                selected: {_pageSize},
                onSelectionChanged: (s) => setState(() => _pageSize = s.first),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_images.isEmpty || _busy) ? null : _convert,
                icon: const Icon(Icons.picture_as_pdf_rounded),
                label: Text(_busy ? 'Converting...' : 'Create PDF (${_images.length})'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class PdfToJpgScreen extends StatefulWidget {
  const PdfToJpgScreen({super.key});
  @override
  State<PdfToJpgScreen> createState() => _PdfToJpgScreenState();
}

class _PdfToJpgScreenState extends State<PdfToJpgScreen> {
  File? _file;
  bool _asPng = false;
  bool _busy = false;
  double _progress = 0;
  String? _error;
  File? _result;
  String? _meta;

  Future<void> _convert() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _progress = 0.05;
      _error = null;
    });
    try {
      final raw = await _file!.readAsBytes();
      final images = await PdfService.renderPagesToImages(
        raw,
        scale: 2.0,
        asPng: _asPng,
        onProgress: (p) => setState(() => _progress = p),
      );
      final base = safeFileName(stripExtension(_file!.uri.pathSegments.last));
      final ext = _asPng ? 'png' : 'jpg';
      Uint8List outBytes;
      String outName;

      if (images.length == 1) {
        outBytes = images.first;
        outName = '$base-page-1.$ext';
      } else {
        final archive = Archive();
        for (var i = 0; i < images.length; i++) {
          archive.addFile(ArchiveFile('${base}_page_${i + 1}.$ext', images[i].length, images[i]));
        }
        outBytes = Uint8List.fromList(ZipEncoder().encode(archive)!);
        outName = '$base-images.zip';
      }

      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: outName,
        toolName: 'PDF to JPG / PNG',
      );
      setState(() {
        _result = saved;
        _meta = '${images.length} image(s)';
      });
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('pdf-to-jpg');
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
              ResultPanel(file: _result!, title: 'Images Ready!', extraMeta: _meta, onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to convert',
                subtitle: 'Single image or ZIP archive for multi-page PDFs',
                icon: Icons.image_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 12),
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: false, label: Text('JPG')),
                  ButtonSegment(value: true, label: Text('PNG')),
                ],
                selected: {_asPng},
                onSelectionChanged: (s) => setState(() => _asPng = s.first),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _convert,
                icon: const Icon(Icons.image_rounded),
                label: Text(_busy ? 'Rendering (${(_progress * 100).round()}%)...' : 'Convert to Images'),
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

class OfficeToPdfScreen extends StatefulWidget {
  const OfficeToPdfScreen({super.key});
  @override
  State<OfficeToPdfScreen> createState() => _OfficeToPdfScreenState();
}

class _OfficeToPdfScreenState extends State<OfficeToPdfScreen> {
  File? _file;
  bool _landscape = true;
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _convert() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final bytes = await _file!.readAsBytes();
      final name = _file!.uri.pathSegments.last;
      final lower = name.toLowerCase();
      Uint8List pdfBytes;
      if (lower.endsWith('.docx')) {
        pdfBytes = OfficeService.docxToPdf(bytes, name);
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
        pdfBytes = OfficeService.spreadsheetToPdf(bytes, name, landscape: _landscape);
      } else if (lower.endsWith('.pptx')) {
        pdfBytes = OfficeService.pptxToPdf(bytes, name);
      } else {
        pdfBytes = OfficeService.textToPdf(utf8.decode(bytes, allowMalformed: true), title: name);
      }
      final saved = await StorageService.saveOutputFile(
        bytes: pdfBytes,
        filename: '${safeFileName(stripExtension(name))}.pdf',
        toolName: 'Office to PDF',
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
    final tool = getToolById('office-to-pdf');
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
              ResultPanel(file: _result!, title: 'Converted to PDF!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Pick DOCX, XLSX, CSV, PPTX, MD or TXT',
                subtitle: '100% offline conversion on device',
                icon: Icons.table_chart_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['docx', 'xlsx', 'csv', 'pptx', 'md', 'txt']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Landscape orientation for spreadsheets'),
                value: _landscape,
                onChanged: (v) => setState(() => _landscape = v ?? true),
              ),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _convert,
                icon: const Icon(Icons.picture_as_pdf_rounded),
                label: Text(_busy ? 'Converting...' : 'Convert to PDF'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class PdfToWordScreen extends StatefulWidget {
  const PdfToWordScreen({super.key});
  @override
  State<PdfToWordScreen> createState() => _PdfToWordScreenState();
}

class _PdfToWordScreenState extends State<PdfToWordScreen> {
  File? _file;
  bool _useOcr = false;
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _convert() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final raw = await _file!.readAsBytes();
      List<ExtractedPdfPage> pages;
      if (_useOcr) {
        final res = await OcrService.recognizePdfBytes(raw, maxPages: 15);
        pages = res.pages.map((p) => ExtractedPdfPage(pageNumber: p.pageNumber, text: p.text)).toList();
      } else {
        pages = PdfService.extractTextByPage(raw);
      }
      final docxBytes = OfficeService.buildDocxFromPages(pages);
      final saved = await StorageService.saveOutputFile(
        bytes: docxBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}.docx',
        toolName: 'PDF to Word (.docx)',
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
    final tool = getToolById('pdf-to-word');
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
              ResultPanel(file: _result!, title: 'Editable .DOCX Ready!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to convert to Word',
                subtitle: 'Exports a real editable OpenXML .docx file',
                icon: Icons.description_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Use ML Kit OCR (for scanned PDFs)'),
                value: _useOcr,
                onChanged: (v) => setState(() => _useOcr = v ?? false),
              ),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _convert,
                icon: const Icon(Icons.description_rounded),
                label: Text(_busy ? 'Converting...' : 'Convert to .DOCX'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class TemplatesToPdfScreen extends StatefulWidget {
  const TemplatesToPdfScreen({super.key});
  @override
  State<TemplatesToPdfScreen> createState() => _TemplatesToPdfScreenState();
}

class _TemplatesToPdfScreenState extends State<TemplatesToPdfScreen> {
  static const _templates = <String, String>{
    'Resume': '# Alex Rahman\nSoftware Engineer & CS Student\nDhaka, Bangladesh | alex@example.com\n\n## Education\n- B.Sc. Computer Science & Engineering (2023-2027), CGPA 3.85\n\n## Experience\n- Frontend Engineering Intern — Built Next.js & Flutter tools\n\n## Skills\n- TypeScript, Dart, Flutter, Python, React, PostgreSQL',
    'Invoice': '# INVOICE #INV-2026-042\nDate: December 24, 2026\nFrom: AllOffice Digital Services\nBill To: Acme Client Ltd.\n\n## Line Items\n- UI Design & Engineering: \$800.00\n- Mobile APK Build: \$450.00\n\n## Total Due: \$1,250.00\nPayment terms: Net 14 days.',
    'Cover Page': '# Term Assignment Report\nCourse: CSE-312 Software Engineering\n\n## Topic\nPrivacy-First Mobile Document Processing\n\n## Submitted By\n- Name: [Your Name]\n- Student ID: [2023-1-60-XXX]\n- Instructor: [Faculty Name]',
    'Minutes': '# Team Weekly Sync\nDate: December 24, 2026\n\n## Discussion\n- Reviewed mobile CamScanner & OCR milestones\n\n## Action Items\n- Finalize release build & share APK',
  };

  final _titleCtrl = TextEditingController(text: 'Resume');
  final _contentCtrl = TextEditingController(text: _templates['Resume']!);
  File? _result;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _contentCtrl.dispose();
    super.dispose();
  }

  Future<void> _export() async {
    final pdfBytes = OfficeService.textToPdf(_contentCtrl.text, title: _titleCtrl.text);
    final saved = await StorageService.saveOutputFile(
      bytes: pdfBytes,
      filename: '${safeFileName(_titleCtrl.text, fallback: 'document')}.pdf',
      toolName: 'Docs & Templates',
    );
    setState(() => _result = saved);
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('html-to-pdf');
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
              ResultPanel(file: _result!, title: 'PDF Generated!', onReset: () => setState(() => _result = null))
            else ...[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: _templates.entries.map((e) => ActionChip(
                      label: Text(e.key),
                      onPressed: () => setState(() {
                        _titleCtrl.text = e.key;
                        _contentCtrl.text = e.value;
                      }),
                    )).toList(),
              ),
              const SizedBox(height: 12),
              TextField(controller: _titleCtrl, decoration: const InputDecoration(labelText: 'Document Title')),
              const SizedBox(height: 12),
              TextField(
                controller: _contentCtrl,
                maxLines: 12,
                style: const TextStyle(fontFamily: 'monospace', fontSize: 12.5),
                decoration: const InputDecoration(labelText: 'Markdown / Plain Text Content'),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _export,
                icon: const Icon(Icons.picture_as_pdf_rounded),
                label: const Text('Export Styled PDF'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
