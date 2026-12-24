import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';
import 'package:image_picker/image_picker.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/ocr_service.dart';
import '../services/office_service.dart';
import '../services/pdf_service.dart';
import '../services/storage_service.dart';
import '../widgets/shared_widgets.dart';

class OcrScreen extends StatefulWidget {
  const OcrScreen({super.key});

  @override
  State<OcrScreen> createState() => _OcrScreenState();
}

class _OcrScreenState extends State<OcrScreen> {
  final _picker = ImagePicker();
  final _textCtrl = TextEditingController();
  File? _file;
  TextRecognitionScript _script = TextRecognitionScript.latin;
  bool _busy = false;
  double _progress = 0;
  String _status = '';
  String? _error;
  List<({int pageNumber, String text, Uint8List imageBytes})> _scannedPages = [];
  File? _exportedFile;

  @override
  void dispose() {
    _textCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickPdf() async {
    final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
    if (f != null) {
      setState(() {
        _file = f;
        _textCtrl.clear();
        _scannedPages = [];
        _exportedFile = null;
        _error = null;
      });
    }
  }

  Future<void> _pickImage(ImageSource source) async {
    final x = await _picker.pickImage(source: source, imageQuality: 92);
    if (x != null) {
      setState(() {
        _file = File(x.path);
        _textCtrl.clear();
        _scannedPages = [];
        _exportedFile = null;
        _error = null;
      });
    }
  }

  Future<void> _runOcr() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _progress = 0.05;
      _status = 'Running on-device ML Kit OCR...';
      _error = null;
    });
    try {
      final isPdf = _file!.path.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        final bytes = await _file!.readAsBytes();
        final res = await OcrService.recognizePdfBytes(
          bytes,
          script: _script,
          maxPages: 15,
          onProgress: (st, pr) {
            if (mounted) {
              setState(() {
                _status = st;
                _progress = pr;
              });
            }
          },
        );
        setState(() {
          _scannedPages = res.pages;
          _textCtrl.text = res.fullText;
        });
      } else {
        final imgBytes = await _file!.readAsBytes();
        final text = await OcrService.recognizeImageFile(_file!, script: _script);
        setState(() {
          _scannedPages = [(pageNumber: 1, text: text, imageBytes: imgBytes)];
          _textCtrl.text = text;
          _progress = 1.0;
        });
      }
    } catch (e) {
      setState(() => _error = 'OCR failed: $e');
    } finally {
      setState(() => _busy = false);
    }
  }

  Future<void> _export(String format) async {
    if (_file == null || _textCtrl.text.trim().isEmpty) return;
    final base = safeFileName(stripExtension(_file!.uri.pathSegments.last));
    Uint8List outBytes;
    String outName;

    if (format == 'txt') {
      outBytes = Uint8List.fromList(utf8.encode(_textCtrl.text));
      outName = '$base-ocr.txt';
    } else if (format == 'docx') {
      final pages = _scannedPages.isNotEmpty
          ? _scannedPages.map((p) => ExtractedPdfPage(pageNumber: p.pageNumber, text: p.text)).toList()
          : [ExtractedPdfPage(pageNumber: 1, text: _textCtrl.text)];
      outBytes = OfficeService.buildDocxFromPages(pages);
      outName = '$base-ocr.docx';
    } else {
      outBytes = PdfService.buildSearchablePdf(
        _scannedPages.map((p) => (imageBytes: p.imageBytes, text: p.text)).toList(),
      );
      outName = '$base-searchable.pdf';
    }

    final saved = await StorageService.saveOutputFile(
      bytes: outBytes,
      filename: outName,
      toolName: 'OCR PDF & Image',
    );
    setState(() => _exportedFile = saved);
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('ocr');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            if (_exportedFile != null)
              ResultPanel(
                file: _exportedFile!,
                title: 'OCR Export Ready!',
                onReset: () => setState(() => _exportedFile = null),
              )
            else ...[
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _pickImage(ImageSource.camera),
                      icon: const Icon(Icons.camera_alt_outlined),
                      label: const Text('Camera'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: () => _pickImage(ImageSource.gallery),
                      icon: const Icon(Icons.image_outlined),
                      label: const Text('Image'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton.icon(
                      onPressed: _pickPdf,
                      icon: const Icon(Icons.picture_as_pdf_outlined),
                      label: const Text('PDF'),
                    ),
                  ),
                ],
              ),
              if (_file != null) ...[
                const SizedBox(height: 12),
                Card(
                  child: ListTile(
                    leading: Icon(Icons.insert_drive_file_rounded, color: tool.color),
                    title: Text(_file!.uri.pathSegments.last, maxLines: 1, overflow: TextOverflow.ellipsis),
                    subtitle: Text(formatBytes(_file!.lengthSync())),
                    trailing: IconButton(
                      icon: const Icon(Icons.close_rounded),
                      onPressed: () => setState(() => _file = null),
                    ),
                  ),
                ),
              ],
              const SizedBox(height: 12),
              DropdownButtonFormField<TextRecognitionScript>(
                initialValue: _script,
                decoration: const InputDecoration(
                  labelText: 'Recognition Script (On-Device Offline)',
                  prefixIcon: Icon(Icons.translate_rounded),
                ),
                items: const [
                  DropdownMenuItem(value: TextRecognitionScript.latin, child: Text('Latin (English, Spanish, French, etc.)')),
                  DropdownMenuItem(value: TextRecognitionScript.devanagiri, child: Text('Devanagari (Hindi / Marathi)')),
                  DropdownMenuItem(value: TextRecognitionScript.chinese, child: Text('Chinese')),
                  DropdownMenuItem(value: TextRecognitionScript.japanese, child: Text('Japanese')),
                  DropdownMenuItem(value: TextRecognitionScript.korean, child: Text('Korean')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _script = v);
                },
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _runOcr,
                icon: const Icon(Icons.text_fields_rounded),
                label: Text(_busy ? _status : 'Run On-Device OCR'),
              ),
              if (_busy) ...[
                const SizedBox(height: 10),
                LinearProgressIndicator(value: _progress, borderRadius: BorderRadius.circular(6)),
              ],
              if (_error != null) ...[
                const SizedBox(height: 12),
                ErrorBanner(message: _error!),
              ],
              if (_textCtrl.text.isNotEmpty) ...[
                const SizedBox(height: 18),
                Row(
                  children: [
                    const Text('Extracted Text', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                    const Spacer(),
                    IconButton(
                      tooltip: 'Copy text',
                      icon: const Icon(Icons.copy_rounded),
                      onPressed: () {
                        Clipboard.setData(ClipboardData(text: _textCtrl.text));
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Copied to clipboard')),
                        );
                      },
                    ),
                  ],
                ),
                TextField(
                  controller: _textCtrl,
                  maxLines: 9,
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 12.5),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => _export('txt'),
                      icon: const Icon(Icons.text_snippet_outlined, size: 17),
                      label: const Text('Save .TXT'),
                    ),
                    OutlinedButton.icon(
                      onPressed: () => _export('docx'),
                      icon: const Icon(Icons.description_outlined, size: 17),
                      label: const Text('Save .DOCX'),
                    ),
                    FilledButton.icon(
                      onPressed: () => _export('pdf'),
                      icon: const Icon(Icons.picture_as_pdf_rounded, size: 17),
                      label: const Text('Searchable PDF'),
                    ),
                  ],
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}
