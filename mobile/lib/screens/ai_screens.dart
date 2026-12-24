import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';

import '../models/tool_item.dart';
import '../services/ai_service.dart';
import '../services/office_service.dart';
import '../services/pdf_service.dart';
import '../state/app_state.dart';
import '../widgets/ai_settings_sheet.dart';
import '../widgets/shared_widgets.dart';

Future<({String fullText, List<ExtractedPdfPage> pages})> _extractDoc(File file) async {
  final bytes = await file.readAsBytes();
  final lower = file.path.toLowerCase();
  if (lower.endsWith('.pdf')) {
    final pages = PdfService.extractTextByPage(bytes);
    return (fullText: pages.map((p) => p.text).join('\n\n').trim(), pages: pages);
  }
  if (lower.endsWith('.docx')) {
    final t = OfficeService.extractTextFromDocx(bytes);
    return (fullText: t, pages: [ExtractedPdfPage(pageNumber: 1, text: t)]);
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.csv')) {
    final t = OfficeService.extractTextFromSpreadsheet(bytes, file.path);
    return (fullText: t, pages: [ExtractedPdfPage(pageNumber: 1, text: t)]);
  }
  final t = utf8.decode(bytes, allowMalformed: true);
  return (fullText: t, pages: [ExtractedPdfPage(pageNumber: 1, text: t)]);
}

class SummarizeScreen extends StatefulWidget {
  const SummarizeScreen({super.key});
  @override
  State<SummarizeScreen> createState() => _SummarizeScreenState();
}

class _SummarizeScreenState extends State<SummarizeScreen> {
  final _textCtrl = TextEditingController();
  File? _file;
  bool _pasteMode = false;
  String _style = 'executive';
  bool _loading = false;
  String? _summary;
  String? _providerLabel;
  String? _error;

  @override
  void dispose() {
    _textCtrl.dispose();
    super.dispose();
  }

  Future<void> _run() async {
    final settings = AppStateScope.of(context).aiSettings;
    setState(() {
      _loading = true;
      _error = null;
      _summary = null;
    });
    try {
      String text;
      if (_pasteMode) {
        text = _textCtrl.text.trim();
        if (text.isEmpty) throw FormatException('Paste text or notes first.');
      } else {
        if (_file == null) throw FormatException('Select a PDF, DOCX, or TXT file first.');
        final ext = await _extractDoc(_file!);
        text = ext.fullText;
        if (text.isEmpty) throw FormatException('No embedded text found. Try OCR first for scanned PDFs.');
      }

      final cloud = await AiService.callCloudAi(
        settings: settings,
        prompt: 'Summarize this document in "$_style" style using clean Markdown:\n\n${text.length > 35000 ? text.substring(0, 35000) : text}',
      );

      if (cloud != null && cloud.isNotEmpty) {
        setState(() {
          _summary = cloud;
          _providerLabel = settings.provider.name.toUpperCase();
        });
      } else {
        setState(() {
          _summary = AiService.localSummarize(text, style: _style);
          _providerLabel = 'Built-in Local AI (Offline)';
        });
      }
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', '').replaceFirst('FormatException: ', ''));
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('summarize');
    return ToolScaffold(
      tool: tool,
      actions: [
        IconButton(
          icon: const Icon(Icons.tune_rounded),
          tooltip: 'AI Settings',
          onPressed: () => showAiSettingsSheet(context),
        ),
      ],
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 16),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('Upload File')),
                ButtonSegment(value: true, label: Text('Paste Notes')),
              ],
              selected: {_pasteMode},
              onSelectionChanged: (s) => setState(() => _pasteMode = s.first),
            ),
            const SizedBox(height: 14),
            if (!_pasteMode)
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Pick PDF, DOCX, XLSX or TXT',
                subtitle: 'Text is extracted offline on your device',
                icon: Icons.upload_file_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf', 'docx', 'xlsx', 'csv', 'txt', 'md']);
                  if (f != null) setState(() => _file = f);
                },
              )
            else
              TextField(
                controller: _textCtrl,
                maxLines: 7,
                decoration: const InputDecoration(hintText: 'Paste lecture notes, article, or meeting transcript...'),
              ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: const [
                ('executive', 'Executive'),
                ('bullets', 'Bullets'),
                ('takeaways', 'Takeaways'),
                ('eli5', 'Simple'),
                ('actions', 'Action Items'),
              ].map((pair) => ChoiceChip(
                    label: Text(pair.$2),
                    selected: _style == pair.$1,
                    onSelected: (_) => setState(() => _style = pair.$1),
                  )).toList(),
            ),
            const SizedBox(height: 14),
            FilledButton.icon(
              onPressed: _loading ? null : _run,
              icon: _loading
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                  : const Icon(Icons.auto_awesome_rounded),
              label: Text(_loading ? 'Summarizing...' : 'Generate AI Summary'),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              ErrorBanner(message: _error!),
            ],
            if (_summary != null) ...[
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Chip(label: Text(_providerLabel ?? 'AI', style: const TextStyle(fontSize: 11))),
                          const Spacer(),
                          IconButton(
                            icon: const Icon(Icons.copy_rounded, size: 18),
                            onPressed: () {
                              Clipboard.setData(ClipboardData(text: _summary!));
                              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Copied')));
                            },
                          ),
                        ],
                      ),
                      const Divider(),
                      MarkdownBody(data: _summary!, selectable: true),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class ChatPdfScreen extends StatefulWidget {
  const ChatPdfScreen({super.key});
  @override
  State<ChatPdfScreen> createState() => _ChatPdfScreenState();
}

class _ChatPdfScreenState extends State<ChatPdfScreen> {
  final _inputCtrl = TextEditingController();
  File? _file;
  List<ExtractedPdfPage> _pages = [];
  final List<({bool isUser, String text})> _messages = [];
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _inputCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadDoc() async {
    final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf', 'docx', 'txt', 'md']);
    if (f == null) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await _extractDoc(f);
      if (res.fullText.isEmpty) throw FormatException('No readable text found. Run OCR first on scanned PDFs.');
      setState(() {
        _file = f;
        _pages = res.pages;
        _messages
          ..clear()
          ..add((
            isUser: false,
            text: 'Indexed **${f.uri.pathSegments.last}** (${_pages.length} page${_pages.length == 1 ? '' : 's'}). Ask any question!',
          ));
      });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('FormatException: ', ''));
    } finally {
      setState(() => _loading = false);
    }
  }

  Future<void> _send() async {
    final q = _inputCtrl.text.trim();
    if (q.isEmpty || _pages.isEmpty || _loading) return;
    _inputCtrl.clear();
    setState(() {
      _messages.add((isUser: true, text: q));
      _loading = true;
    });
    try {
      final settings = AppStateScope.of(context).aiSettings;
      final ctx = _pages.map((p) => '[Page ${p.pageNumber}]\n${p.text}').join('\n\n');
      final cloud = await AiService.callCloudAi(
        settings: settings,
        systemPrompt: 'Answer strictly from the document and cite page numbers like (p. 2).',
        prompt: 'Document:\n${ctx.length > 35000 ? ctx.substring(0, 35000) : ctx}\n\nQuestion: $q',
      );
      final answer = (cloud != null && cloud.isNotEmpty)
          ? cloud
          : AiService.localAnswerQuestion(_pages, q);
      setState(() => _messages.add((isUser: false, text: answer)));
    } catch (e) {
      setState(() => _messages.add((isUser: false, text: 'Error: $e')));
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('chat-pdf');
    return ToolScaffold(
      tool: tool,
      actions: [
        IconButton(icon: const Icon(Icons.tune_rounded), onPressed: () => showAiSettingsSheet(context)),
        if (_file != null)
          IconButton(
            icon: const Icon(Icons.swap_horiz_rounded),
            onPressed: _loadDoc,
          ),
      ],
      body: _file == null
          ? Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ToolHeaderBanner(tool: tool),
                  const SizedBox(height: 16),
                  DropCardButton(
                    title: 'Select PDF, Word or TXT to chat',
                    subtitle: 'Answers cite exact page numbers',
                    icon: Icons.chat_bubble_outline_rounded,
                    color: tool.color,
                    onTap: _loadDoc,
                  ),
                  if (_loading) const Padding(padding: EdgeInsets.all(16), child: Center(child: CircularProgressIndicator())),
                  if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
                ],
              ),
            )
          : Column(
              children: [
                Expanded(
                  child: ListView.builder(
                    padding: const EdgeInsets.all(16),
                    itemCount: _messages.length,
                    itemBuilder: (_, idx) {
                      final m = _messages[idx];
                      return Align(
                        alignment: m.isUser ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          margin: const EdgeInsets.only(bottom: 10),
                          padding: const EdgeInsets.all(12),
                          constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.82),
                          decoration: BoxDecoration(
                            color: m.isUser ? tool.color : Theme.of(context).cardTheme.color,
                            borderRadius: BorderRadius.circular(14),
                            border: m.isUser ? null : Border.all(color: Colors.grey.withValues(alpha: 0.25)),
                          ),
                          child: m.isUser
                              ? Text(m.text, style: const TextStyle(color: Colors.white))
                              : MarkdownBody(data: m.text, selectable: true),
                        ),
                      );
                    },
                  ),
                ),
                if (_loading) const LinearProgressIndicator(),
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _inputCtrl,
                          onSubmitted: (_) => _send(),
                          decoration: const InputDecoration(hintText: 'Ask a question...'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      IconButton.filled(onPressed: _send, icon: const Icon(Icons.send_rounded)),
                    ],
                  ),
                ),
              ],
            ),
    );
  }
}

class StudyAiScreen extends StatefulWidget {
  const StudyAiScreen({super.key});
  @override
  State<StudyAiScreen> createState() => _StudyAiScreenState();
}

class _StudyAiScreenState extends State<StudyAiScreen> {
  final _notesCtrl = TextEditingController();
  File? _file;
  bool _pasteMode = false;
  StudyKit? _kit;
  int _tab = 0;
  final Set<int> _flipped = {};
  final Map<int, int> _answers = {};
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _generate() async {
    setState(() {
      _loading = true;
      _error = null;
      _kit = null;
      _flipped.clear();
      _answers.clear();
    });
    try {
      String text;
      if (_pasteMode) {
        text = _notesCtrl.text.trim();
        if (text.isEmpty) throw FormatException('Paste study notes first.');
      } else {
        if (_file == null) throw FormatException('Pick a lecture PDF or DOCX first.');
        text = (await _extractDoc(_file!)).fullText;
        if (text.isEmpty) throw FormatException('No embedded text found.');
      }
      setState(() => _kit = AiService.localGenerateStudyKit(text));
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('FormatException: ', ''));
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('study-ai');
    return ToolScaffold(
      tool: tool,
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 14),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('Lecture File')),
                ButtonSegment(value: true, label: Text('Paste Notes')),
              ],
              selected: {_pasteMode},
              onSelectionChanged: (s) => setState(() => _pasteMode = s.first),
            ),
            const SizedBox(height: 12),
            if (!_pasteMode)
              DropCardButton(
                title: _file != null ? _file!.uri.pathSegments.last : 'Pick Lecture PDF / DOCX / TXT',
                subtitle: 'Generates flashcards, MCQs & glossary offline',
                icon: Icons.school_rounded,
                color: tool.color,
                onTap: () async {
                  final f = await PickerHelper.pickSingleFile(allowedExtensions: ['pdf', 'docx', 'txt', 'md']);
                  if (f != null) setState(() => _file = f);
                },
              )
            else
              TextField(
                controller: _notesCtrl,
                maxLines: 6,
                decoration: const InputDecoration(hintText: 'Paste textbook chapter or lecture notes...'),
              ),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _loading ? null : _generate,
              icon: const Icon(Icons.auto_stories_rounded),
              label: const Text('Build Study Kit'),
            ),
            if (_error != null) ...[const SizedBox(height: 12), ErrorBanner(message: _error!)],
            if (_kit != null) ...[
              const SizedBox(height: 16),
              SegmentedButton<int>(
                segments: [
                  ButtonSegment(value: 0, label: Text('Cards (${_kit!.flashcards.length})')),
                  ButtonSegment(value: 1, label: Text('Quiz (${_kit!.quiz.length})')),
                  ButtonSegment(value: 2, label: Text('Terms (${_kit!.glossary.length})')),
                ],
                selected: {_tab},
                onSelectionChanged: (s) => setState(() => _tab = s.first),
              ),
              const SizedBox(height: 12),
              if (_tab == 0)
                ...List.generate(_kit!.flashcards.length, (i) {
                  final c = _kit!.flashcards[i];
                  final isBack = _flipped.contains(i);
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => setState(() => isBack ? _flipped.remove(i) : _flipped.add(i)),
                      child: Card(
                        color: isBack ? tool.color.withValues(alpha: 0.12) : null,
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'CARD ${i + 1} · ${isBack ? 'ANSWER' : 'QUESTION'} (tap to flip)',
                                style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: Colors.grey),
                              ),
                              const SizedBox(height: 6),
                              Text(isBack ? c.back : c.front, style: const TextStyle(fontSize: 14, height: 1.4)),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                })
              else if (_tab == 1)
                ...List.generate(_kit!.quiz.length, (qi) {
                  final q = _kit!.quiz[qi];
                  final picked = _answers[qi];
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${qi + 1}. ${q.question}', style: const TextStyle(fontWeight: FontWeight.w600)),
                            const SizedBox(height: 10),
                            ...List.generate(q.options.length, (oi) {
                              final correct = oi == q.correctIndex;
                              final chosen = picked == oi;
                              Color? bg;
                              if (picked != null && correct) bg = const Color(0xFF059669).withValues(alpha: 0.18);
                              if (picked != null && chosen && !correct) bg = const Color(0xFFE11D48).withValues(alpha: 0.18);
                              return Container(
                                margin: const EdgeInsets.only(bottom: 6),
                                width: double.infinity,
                                child: OutlinedButton(
                                  style: OutlinedButton.styleFrom(backgroundColor: bg, alignment: Alignment.centerLeft),
                                  onPressed: () => setState(() => _answers[qi] = oi),
                                  child: Text(q.options[oi]),
                                ),
                              );
                            }),
                          ],
                        ),
                      ),
                    ),
                  );
                })
              else
                Card(
                  child: Column(
                    children: _kit!.glossary
                        .map((g) => ListTile(
                              title: Text(g.term, style: const TextStyle(fontWeight: FontWeight.w700)),
                              subtitle: Text(g.definition),
                            ))
                        .toList(),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class AiWriterScreen extends StatefulWidget {
  const AiWriterScreen({super.key});
  @override
  State<AiWriterScreen> createState() => _AiWriterScreenState();
}

class _AiWriterScreenState extends State<AiWriterScreen> {
  final _inputCtrl = TextEditingController();
  String _mode = 'email';
  String _tone = 'Professional';
  bool _loading = false;
  String? _output;

  @override
  void dispose() {
    _inputCtrl.dispose();
    super.dispose();
  }

  Future<void> _generate() async {
    if (_inputCtrl.text.trim().isEmpty) return;
    setState(() {
      _loading = true;
      _output = null;
    });
    try {
      final settings = AppStateScope.of(context).aiSettings;
      final cloud = await AiService.callCloudAi(
        settings: settings,
        systemPrompt: 'You are an expert student and office writing assistant. Tone: $_tone. Output Markdown.',
        prompt: 'Task: $_mode\nInput: ${_inputCtrl.text.trim()}',
      );
      setState(() {
        _output = (cloud != null && cloud.isNotEmpty)
            ? cloud
            : AiService.localWriterDraft(_mode, _inputCtrl.text, _tone);
      });
    } catch (e) {
      setState(() => _output = 'Error: $e');
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final tool = getToolById('ai-writer');
    return ToolScaffold(
      tool: tool,
      actions: [
        IconButton(icon: const Icon(Icons.tune_rounded), onPressed: () => showAiSettingsSheet(context)),
      ],
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            ToolHeaderBanner(tool: tool),
            const SizedBox(height: 14),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: const [
                ('email', 'Email'),
                ('cover-letter', 'Cover Letter'),
                ('minutes', 'Minutes'),
                ('outline', 'Outline'),
                ('polish', 'Polish'),
                ('translate', 'Translate EN↔BN'),
              ].map((m) => ChoiceChip(
                    label: Text(m.$2),
                    selected: _mode == m.$1,
                    onSelected: (_) => setState(() => _mode = m.$1),
                  )).toList(),
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _tone,
              decoration: const InputDecoration(labelText: 'Tone'),
              items: const ['Professional', 'Friendly', 'Formal Academic', 'Concise']
                  .map((t) => DropdownMenuItem(value: t, child: Text(t)))
                  .toList(),
              onChanged: (v) {
                if (v != null) setState(() => _tone = v);
              },
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _inputCtrl,
              maxLines: 6,
              decoration: const InputDecoration(hintText: 'Describe what you want written or paste text to polish/translate...'),
            ),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _loading ? null : _generate,
              icon: const Icon(Icons.auto_awesome_rounded),
              label: Text(_loading ? 'Generating...' : 'Generate Draft'),
            ),
            if (_output != null) ...[
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Align(
                        alignment: Alignment.centerRight,
                        child: IconButton(
                          icon: const Icon(Icons.copy_rounded),
                          onPressed: () {
                            Clipboard.setData(ClipboardData(text: _output!));
                            ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Copied')));
                          },
                        ),
                      ),
                      MarkdownBody(data: _output!, selectable: true),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
