import 'dart:io';
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:intl/intl.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/pdf_service.dart';
import '../services/storage_service.dart';
import '../widgets/shared_widgets.dart';

class _SigPainter extends CustomPainter {
  final List<List<Offset>> strokes;
  final Color color;
  _SigPainter(this.strokes, this.color);

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 3.2
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round
      ..style = PaintingStyle.stroke;

    for (final s in strokes) {
      if (s.length < 2) continue;
      final path = Path()..moveTo(s[0].dx, s[0].dy);
      for (var i = 1; i < s.length; i++) {
        path.lineTo(s[i].dx, s[i].dy);
      }
      canvas.drawPath(path, paint);
    }
  }

  @override
  bool shouldRepaint(covariant _SigPainter old) => true;
}

class SignScreen extends StatefulWidget {
  const SignScreen({super.key});
  @override
  State<SignScreen> createState() => _SignScreenState();
}

class _SignScreenState extends State<SignScreen> {
  File? _file;
  int _pageCount = 1;
  int _targetPage = 1;
  final List<List<Offset>> _strokes = [];
  final _padKey = GlobalKey();
  Color _ink = const Color(0xFF0F172A);
  bool _includeDate = true;
  double _xPct = 0.56;
  double _yPct = 0.78;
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
        _pageCount = count;
        _targetPage = count;
        _error = null;
      });
    } catch (e) {
      setState(() => _error = 'Could not read PDF: $e');
    }
  }

  Future<Uint8List> _renderSignaturePng() async {
    final boundary = _padKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
    if (boundary == null) throw Exception('Draw your signature first.');
    final image = await boundary.toImage(pixelRatio: 2.5);
    final byteData = await image.toByteData(format: ui.ImageByteFormat.png);
    if (byteData == null) throw Exception('Could not encode signature.');
    return byteData.buffer.asUint8List();
  }

  Future<void> _sign() async {
    if (_file == null || _strokes.isEmpty) {
      setState(() => _error = 'Select a PDF and draw your signature first.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final sigPng = await _renderSignaturePng();
      final pdfBytes = PdfService.signPdf(
        await _file!.readAsBytes(),
        signaturePngBytes: sigPng,
        pageIndex: _targetPage - 1,
        xPct: _xPct,
        yPct: _yPct,
        widthPct: 0.3,
        dateStamp: _includeDate ? DateFormat('MMM d, yyyy').format(DateTime.now()) : null,
      );
      final saved = await StorageService.saveOutputFile(
        bytes: pdfBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-signed.pdf',
        toolName: 'Sign PDF',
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
    final tool = getToolById('sign');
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
                title: 'PDF Signed!',
                originalSizeBytes: _file?.lengthSync(),
                extraMeta: 'Page $_targetPage',
                onReset: () => setState(() {
                  _file = null;
                  _strokes.clear();
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: _file != null ? '${_file!.uri.pathSegments.last} ($_pageCount pages)' : 'Select PDF to sign',
                subtitle: 'Draw your signature below and choose placement',
                icon: Icons.draw_rounded,
                color: tool.color,
                onTap: _pick,
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  const Text('Draw Signature', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
                  const Spacer(),
                  for (final c in const [Color(0xFF0F172A), Color(0xFF1D4ED8), Color(0xFF991B1B)])
                    GestureDetector(
                      onTap: () => setState(() => _ink = c),
                      child: Container(
                        width: 22,
                        height: 22,
                        margin: const EdgeInsets.only(left: 8),
                        decoration: BoxDecoration(
                          color: c,
                          shape: BoxShape.circle,
                          border: Border.all(color: _ink == c ? Colors.blue : Colors.white, width: 2),
                        ),
                      ),
                    ),
                  TextButton(onPressed: () => setState(() => _strokes.clear()), child: const Text('Clear')),
                ],
              ),
              Container(
                height: 170,
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: Colors.grey.withValues(alpha: 0.4)),
                ),
                clipBehavior: Clip.antiAlias,
                child: RepaintBoundary(
                  key: _padKey,
                  child: GestureDetector(
                    onPanStart: (d) => setState(() => _strokes.add([d.localPosition])),
                    onPanUpdate: (d) => setState(() => _strokes.last.add(d.localPosition)),
                    child: CustomPaint(
                      painter: _SigPainter(_strokes, _ink),
                      size: Size.infinite,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              if (_file != null)
                Row(
                  children: [
                    const Text('Target Page: '),
                    DropdownButton<int>(
                      value: _targetPage,
                      items: List.generate(
                        _pageCount,
                        (i) => DropdownMenuItem(value: i + 1, child: Text('Page ${i + 1}')),
                      ),
                      onChanged: (v) {
                        if (v != null) setState(() => _targetPage = v);
                      },
                    ),
                  ],
                ),
              Text('Horizontal position (${(_xPct * 100).round()}%)', style: const TextStyle(fontSize: 12)),
              Slider(value: _xPct, min: 0.05, max: 0.65, onChanged: (v) => setState(() => _xPct = v)),
              Text('Vertical position (${(_yPct * 100).round()}%)', style: const TextStyle(fontSize: 12)),
              Slider(value: _yPct, min: 0.05, max: 0.85, onChanged: (v) => setState(() => _yPct = v)),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Add date stamp below signature', style: TextStyle(fontSize: 13.5)),
                value: _includeDate,
                onChanged: (v) => setState(() => _includeDate = v ?? true),
              ),
              const SizedBox(height: 8),
              FilledButton.icon(
                onPressed: _busy ? null : _sign,
                icon: const Icon(Icons.draw_rounded),
                label: Text(_busy ? 'Signing...' : 'Apply Signature & Save'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class RotateScreen extends StatefulWidget {
  const RotateScreen({super.key});
  @override
  State<RotateScreen> createState() => _RotateScreenState();
}

class _RotateScreenState extends State<RotateScreen> {
  File? _file;
  int _angle = 90;
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _apply() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final raw = await _file!.readAsBytes();
      final count = PdfService.getPageCount(raw);
      final map = {for (var i = 0; i < count; i++) i: _angle};
      final outBytes = PdfService.rotatePdf(raw, map);
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-rotated.pdf',
        toolName: 'Rotate PDF',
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
    final tool = getToolById('rotate');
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
              ResultPanel(file: _result!, title: 'PDF Rotated!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to rotate',
                subtitle: 'Rotate every page clockwise by 90°, 180°, or 270°',
                icon: Icons.rotate_right_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              SegmentedButton<int>(
                segments: const [
                  ButtonSegment(value: 90, label: Text('90° Right')),
                  ButtonSegment(value: 180, label: Text('180° Flip')),
                  ButtonSegment(value: 270, label: Text('90° Left')),
                ],
                selected: {_angle},
                onSelectionChanged: (s) => setState(() => _angle = s.first),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _apply,
                icon: const Icon(Icons.rotate_right_rounded),
                label: const Text('Rotate & Save PDF'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class CropScreen extends StatefulWidget {
  const CropScreen({super.key});
  @override
  State<CropScreen> createState() => _CropScreenState();
}

class _CropScreenState extends State<CropScreen> {
  File? _file;
  double _top = 5, _bottom = 5, _left = 5, _right = 5;
  bool _applyAll = true;
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _crop() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final outBytes = PdfService.cropPdf(
        await _file!.readAsBytes(),
        topPct: _top,
        rightPct: _right,
        bottomPct: _bottom,
        leftPct: _left,
        applyToAll: _applyAll,
      );
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-cropped.pdf',
        toolName: 'Crop PDF',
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
    final tool = getToolById('crop');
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
              ResultPanel(file: _result!, title: 'PDF Cropped!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to crop',
                subtitle: 'Set percentage margins to trim',
                icon: Icons.crop_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              for (final s in [
                ('Top', _top, (double v) => setState(() => _top = v)),
                ('Bottom', _bottom, (double v) => setState(() => _bottom = v)),
                ('Left', _left, (double v) => setState(() => _left = v)),
                ('Right', _right, (double v) => setState(() => _right = v)),
              ]) ...[
                Text('${s.$1} Margin: ${s.$2.round()}%', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                Slider(value: s.$2, min: 0, max: 35, onChanged: s.$3),
              ],
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Apply to all pages'),
                value: _applyAll,
                onChanged: (v) => setState(() => _applyAll = v ?? true),
              ),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _crop,
                icon: const Icon(Icons.crop_rounded),
                label: const Text('Crop & Save PDF'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class WatermarkScreen extends StatefulWidget {
  const WatermarkScreen({super.key});
  @override
  State<WatermarkScreen> createState() => _WatermarkScreenState();
}

class _WatermarkScreenState extends State<WatermarkScreen> {
  File? _file;
  final _textCtrl = TextEditingController(text: 'CONFIDENTIAL');
  double _opacity = 0.25;
  double _size = 42;
  String _position = 'center';
  bool _busy = false;
  String? _error;
  File? _result;

  @override
  void dispose() {
    _textCtrl.dispose();
    super.dispose();
  }

  Future<void> _apply() async {
    if (_file == null || _textCtrl.text.trim().isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final outBytes = PdfService.watermarkPdf(
        await _file!.readAsBytes(),
        text: _textCtrl.text.trim(),
        color: const Color(0xFF475569),
        opacity: _opacity,
        fontSize: _size,
        rotationDeg: 45,
        position: _position,
      );
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-watermarked.pdf',
        toolName: 'Watermark PDF',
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
    final tool = getToolById('watermark');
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
              ResultPanel(file: _result!, title: 'Watermark Applied!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to watermark',
                subtitle: 'Stamp confidential, draft, or custom text',
                icon: Icons.branding_watermark_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              TextField(controller: _textCtrl, decoration: const InputDecoration(labelText: 'Watermark Text')),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _position,
                decoration: const InputDecoration(labelText: 'Placement'),
                items: const [
                  DropdownMenuItem(value: 'center', child: Text('Center')),
                  DropdownMenuItem(value: 'tile', child: Text('Tiled Grid (All Over)')),
                  DropdownMenuItem(value: 'top-left', child: Text('Top Left')),
                  DropdownMenuItem(value: 'top-right', child: Text('Top Right')),
                  DropdownMenuItem(value: 'bottom-left', child: Text('Bottom Left')),
                  DropdownMenuItem(value: 'bottom-right', child: Text('Bottom Right')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _position = v);
                },
              ),
              const SizedBox(height: 10),
              Text('Opacity: ${(_opacity * 100).round()}%', style: const TextStyle(fontSize: 12.5)),
              Slider(value: _opacity, min: 0.08, max: 0.85, onChanged: (v) => setState(() => _opacity = v)),
              Text('Font Size: ${_size.round()} pt', style: const TextStyle(fontSize: 12.5)),
              Slider(value: _size, min: 18, max: 76, onChanged: (v) => setState(() => _size = v)),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _apply,
                icon: const Icon(Icons.branding_watermark_rounded),
                label: const Text('Apply Watermark'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class PageNumbersScreen extends StatefulWidget {
  const PageNumbersScreen({super.key});
  @override
  State<PageNumbersScreen> createState() => _PageNumbersScreenState();
}

class _PageNumbersScreenState extends State<PageNumbersScreen> {
  File? _file;
  String _position = 'bottom-center';
  String _format = 'page-of-total';
  bool _skipCover = false;
  bool _busy = false;
  String? _error;
  File? _result;

  Future<void> _apply() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final outBytes = PdfService.addPageNumbers(
        await _file!.readAsBytes(),
        position: _position,
        format: _format,
        skipFirstPage: _skipCover,
      );
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-numbered.pdf',
        toolName: 'Page Numbers',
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
    final tool = getToolById('page-numbers');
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
              ResultPanel(file: _result!, title: 'Page Numbers Added!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to number',
                subtitle: 'Thesis-ready numbering with cover-page skip option',
                icon: Icons.format_list_numbered_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                initialValue: _position,
                decoration: const InputDecoration(labelText: 'Position'),
                items: const [
                  DropdownMenuItem(value: 'bottom-center', child: Text('Bottom Center')),
                  DropdownMenuItem(value: 'bottom-right', child: Text('Bottom Right')),
                  DropdownMenuItem(value: 'bottom-left', child: Text('Bottom Left')),
                  DropdownMenuItem(value: 'top-center', child: Text('Top Center')),
                  DropdownMenuItem(value: 'top-right', child: Text('Top Right')),
                  DropdownMenuItem(value: 'top-left', child: Text('Top Left')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _position = v);
                },
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: _format,
                decoration: const InputDecoration(labelText: 'Format'),
                items: const [
                  DropdownMenuItem(value: 'page-of-total', child: Text('Page 1 of 10')),
                  DropdownMenuItem(value: 'num-of-total', child: Text('1 / 10')),
                  DropdownMenuItem(value: 'page-num', child: Text('Page 1')),
                  DropdownMenuItem(value: 'num-only', child: Text('1')),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _format = v);
                },
              ),
              CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Skip cover page (page 1)'),
                value: _skipCover,
                onChanged: (v) => setState(() => _skipCover = v ?? false),
              ),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _apply,
                icon: const Icon(Icons.format_list_numbered_rounded),
                label: const Text('Add Page Numbers'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}
