import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:image_picker/image_picker.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/image_cv_service.dart';
import '../services/pdf_service.dart';
import '../services/storage_service.dart';
import '../widgets/shared_widgets.dart';

class ProtectScreen extends StatefulWidget {
  const ProtectScreen({super.key});
  @override
  State<ProtectScreen> createState() => _ProtectScreenState();
}

class _ProtectScreenState extends State<ProtectScreen> {
  File? _file;
  final _pwdCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();
  bool _aes256 = true;
  bool _obscure = true;
  bool _busy = false;
  String? _error;
  File? _result;

  @override
  void dispose() {
    _pwdCtrl.dispose();
    _confirmCtrl.dispose();
    super.dispose();
  }

  Future<void> _protect() async {
    if (_file == null) return;
    if (_pwdCtrl.text.isEmpty) {
      setState(() => _error = 'Enter a password.');
      return;
    }
    if (_pwdCtrl.text != _confirmCtrl.text) {
      setState(() => _error = 'Passwords do not match.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final outBytes = PdfService.protectPdf(
        await _file!.readAsBytes(),
        _pwdCtrl.text,
        aes256: _aes256,
      );
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-protected.pdf',
        toolName: 'Protect PDF',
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
    final tool = getToolById('protect');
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
                title: 'PDF Encrypted!',
                extraMeta: _aes256 ? 'AES-256 R6' : 'RC4-128',
                onReset: () => setState(() {
                  _file = null;
                  _pwdCtrl.clear();
                  _confirmCtrl.clear();
                  _result = null;
                }),
              )
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select PDF to encrypt',
                subtitle: 'Password never leaves your device',
                icon: Icons.lock_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _pwdCtrl,
                obscureText: _obscure,
                decoration: InputDecoration(
                  labelText: 'Password',
                  suffixIcon: IconButton(
                    icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _confirmCtrl,
                obscureText: _obscure,
                decoration: const InputDecoration(labelText: 'Confirm Password'),
              ),
              const SizedBox(height: 12),
              SegmentedButton<bool>(
                segments: const [
                  ButtonSegment(value: true, label: Text('AES-256 (Strong)')),
                  ButtonSegment(value: false, label: Text('RC4-128 (Legacy)')),
                ],
                selected: {_aes256},
                onSelectionChanged: (s) => setState(() => _aes256 = s.first),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _protect,
                icon: const Icon(Icons.lock_rounded),
                label: Text(_busy ? 'Encrypting...' : 'Encrypt PDF'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class UnlockScreen extends StatefulWidget {
  const UnlockScreen({super.key});
  @override
  State<UnlockScreen> createState() => _UnlockScreenState();
}

class _UnlockScreenState extends State<UnlockScreen> {
  File? _file;
  final _pwdCtrl = TextEditingController();
  bool _busy = false;
  String? _error;
  File? _result;

  @override
  void dispose() {
    _pwdCtrl.dispose();
    super.dispose();
  }

  Future<void> _unlock() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final outBytes = PdfService.unlockPdf(await _file!.readAsBytes(), _pwdCtrl.text);
      final saved = await StorageService.saveOutputFile(
        bytes: outBytes,
        filename: '${safeFileName(stripExtension(_file!.uri.pathSegments.last))}-unlocked.pdf',
        toolName: 'Unlock PDF',
      );
      setState(() => _result = saved);
    } catch (e) {
      setState(() => _error = 'Could not unlock PDF — check the password and try again.');
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('unlock');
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
              ResultPanel(file: _result!, title: 'PDF Unlocked!', originalSizeBytes: _file?.lengthSync(), onReset: () => setState(() { _file = null; _pwdCtrl.clear(); _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Select protected PDF',
                subtitle: 'Requires the valid document password',
                icon: Icons.lock_open_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf']);
                  if (f != null) setState(() => _file = f);
                },
              ),
              const SizedBox(height: 14),
              TextField(controller: _pwdCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'PDF Password')),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _unlock,
                icon: const Icon(Icons.lock_open_rounded),
                label: Text(_busy ? 'Unlocking...' : 'Unlock PDF'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class ImageToolsScreen extends StatefulWidget {
  const ImageToolsScreen({super.key});
  @override
  State<ImageToolsScreen> createState() => _ImageToolsScreenState();
}

class _ImageToolsScreenState extends State<ImageToolsScreen> {
  final _picker = ImagePicker();
  final _wCtrl = TextEditingController();
  final _hCtrl = TextEditingController();
  final _kbCtrl = TextEditingController(text: '95');
  File? _file;
  String _format = 'jpg';
  bool _busy = false;
  String? _error;
  File? _result;
  String? _meta;

  @override
  void dispose() {
    _wCtrl.dispose();
    _hCtrl.dispose();
    _kbCtrl.dispose();
    super.dispose();
  }

  Future<void> _pick() async {
    final x = await _picker.pickImage(source: ImageSource.gallery);
    if (x != null) setState(() => _file = File(x.path));
  }

  Future<void> _process() async {
    if (_file == null) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final raw = await _file!.readAsBytes();
      final res = await ImageCvService.compressAndResize(
        sourceBytes: raw,
        targetWidth: int.tryParse(_wCtrl.text.trim()),
        targetHeight: int.tryParse(_hCtrl.text.trim()),
        format: _format,
        targetKb: int.tryParse(_kbCtrl.text.trim()) ?? 0,
      );
      final base = safeFileName(stripExtension(_file!.uri.pathSegments.last));
      final saved = await StorageService.saveOutputFile(
        bytes: res.bytes,
        filename: '$base-${res.width}x${res.height}.$_format',
        toolName: 'Image KB Compressor',
      );
      setState(() {
        _result = saved;
        _meta = '${res.width}×${res.height} px';
      });
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('image-tools');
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
              ResultPanel(file: _result!, title: 'Image Optimized!', originalSizeBytes: _file?.lengthSync(), extraMeta: _meta, onReset: () => setState(() { _file = null; _result = null; }))
            else ...[
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Pick image to resize / compress',
                subtitle: 'Ideal for exam & job portal exact KB limits',
                icon: Icons.tune_rounded,
                color: tool.color,
                onTap: _pick,
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  ActionChip(
                    label: const Text('Job Photo 300×300 (≤100KB)'),
                    onPressed: () => setState(() {
                      _wCtrl.text = '300';
                      _hCtrl.text = '300';
                      _kbCtrl.text = '95';
                      _format = 'jpg';
                    }),
                  ),
                  ActionChip(
                    label: const Text('Signature 300×80 (≤60KB)'),
                    onPressed: () => setState(() {
                      _wCtrl.text = '300';
                      _hCtrl.text = '80';
                      _kbCtrl.text = '55';
                      _format = 'jpg';
                    }),
                  ),
                  ActionChip(
                    label: const Text('Passport 600×600'),
                    onPressed: () => setState(() {
                      _wCtrl.text = '600';
                      _hCtrl.text = '600';
                      _kbCtrl.text = '190';
                      _format = 'jpg';
                    }),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: TextField(controller: _wCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Width (px)'))),
                  const SizedBox(width: 10),
                  Expanded(child: TextField(controller: _hCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Height (px)'))),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: TextField(controller: _kbCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Target Max KB (0=auto)'))),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _format,
                      decoration: const InputDecoration(labelText: 'Format'),
                      items: const [
                        DropdownMenuItem(value: 'jpg', child: Text('JPG')),
                        DropdownMenuItem(value: 'png', child: Text('PNG')),
                      ],
                      onChanged: (v) {
                        if (v != null) setState(() => _format = v);
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: (_file == null || _busy) ? null : _process,
                icon: const Icon(Icons.compress_rounded),
                label: Text(_busy ? 'Optimizing...' : 'Compress & Save Image'),
              ),
              if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            ],
          ],
        ),
      ),
    );
  }
}

class QrScreen extends StatefulWidget {
  const QrScreen({super.key});
  @override
  State<QrScreen> createState() => _QrScreenState();
}

class _QrScreenState extends State<QrScreen> {
  final _qrKey = GlobalKey();
  String _mode = 'url';
  final _urlCtrl = TextEditingController(text: 'https://all-office-solution.vercel.app');
  final _ssidCtrl = TextEditingController();
  final _wifiPassCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _textCtrl = TextEditingController();

  @override
  void dispose() {
    _urlCtrl.dispose();
    _ssidCtrl.dispose();
    _wifiPassCtrl.dispose();
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _textCtrl.dispose();
    super.dispose();
  }

  String get _payload => switch (_mode) {
        'wifi' => 'WIFI:T:WPA;S:${_ssidCtrl.text};P:${_wifiPassCtrl.text};;',
        'vcard' => 'BEGIN:VCARD\nVERSION:3.0\nFN:${_nameCtrl.text}\nTEL:${_phoneCtrl.text}\nEND:VCARD',
        'text' => _textCtrl.text.trim().isNotEmpty ? _textCtrl.text.trim() : 'AllOffice Studio',
        _ => _urlCtrl.text.trim().isNotEmpty ? _urlCtrl.text.trim() : 'https://all-office-solution.vercel.app',
      };

  Future<void> _saveAndShare() async {
    final boundary = _qrKey.currentContext?.findRenderObject() as RenderRepaintBoundary?;
    if (boundary == null) return;
    final img = await boundary.toImage(pixelRatio: 3.0);
    final bytes = (await img.toByteData(format: ui.ImageByteFormat.png))!.buffer.asUint8List();
    final saved = await StorageService.saveOutputFile(
      bytes: bytes,
      filename: 'qr-$_mode-${DateTime.now().millisecondsSinceEpoch}.png',
      toolName: 'QR Code Studio',
    );
    await StorageService.shareFile(saved);
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('qr');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'url', label: Text('URL')),
                ButtonSegment(value: 'wifi', label: Text('Wi-Fi')),
                ButtonSegment(value: 'vcard', label: Text('Card')),
                ButtonSegment(value: 'text', label: Text('Text')),
              ],
              selected: {_mode},
              onSelectionChanged: (s) => setState(() => _mode = s.first),
            ),
            const SizedBox(height: 14),
            if (_mode == 'url')
              TextField(controller: _urlCtrl, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Website URL'))
            else if (_mode == 'wifi') ...[
              TextField(controller: _ssidCtrl, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Wi-Fi SSID')),
              const SizedBox(height: 10),
              TextField(controller: _wifiPassCtrl, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Password')),
            ] else if (_mode == 'vcard') ...[
              TextField(controller: _nameCtrl, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Full Name')),
              const SizedBox(height: 10),
              TextField(controller: _phoneCtrl, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Phone')),
            ] else
              TextField(controller: _textCtrl, onChanged: (_) => setState(() {}), maxLines: 3, decoration: const InputDecoration(labelText: 'Text')),
            const SizedBox(height: 20),
            Center(
              child: RepaintBoundary(
                key: _qrKey,
                child: Container(
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: Colors.grey.withValues(alpha: 0.25)),
                  ),
                  child: QrImageView(data: _payload, size: 220),
                ),
              ),
            ),
            const SizedBox(height: 20),
            FilledButton.icon(
              onPressed: _saveAndShare,
              icon: const Icon(Icons.share_rounded),
              label: const Text('Save & Share QR PNG'),
            ),
          ],
        ),
      ),
    );
  }
}
