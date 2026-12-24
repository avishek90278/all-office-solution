import 'dart:convert';
import 'dart:math';

import 'package:http/http.dart' as http;

import 'pdf_service.dart';
import 'storage_service.dart';

class StudyFlashcard {
  final String front;
  final String back;
  const StudyFlashcard({required this.front, required this.back});
}

class StudyQuizQuestion {
  final String question;
  final List<String> options;
  final int correctIndex;
  final String explanation;
  const StudyQuizQuestion({
    required this.question,
    required this.options,
    required this.correctIndex,
    required this.explanation,
  });
}

class StudyKit {
  final List<StudyFlashcard> flashcards;
  final List<StudyQuizQuestion> quiz;
  final List<({String term, String definition})> glossary;
  const StudyKit({
    required this.flashcards,
    required this.quiz,
    required this.glossary,
  });
}

class AiService {
  static const _stopWords = {
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'are', 'was', 'were',
    'have', 'has', 'had', 'not', 'but', 'what', 'all', 'can', 'when', 'your',
    'there', 'use', 'word', 'how', 'each', 'which', 'their', 'will', 'other',
    'about', 'many', 'then', 'them', 'these', 'some', 'would', 'make', 'like',
    'into', 'time', 'look', 'two', 'more', 'write', 'see', 'number', 'way',
    'could', 'people', 'than', 'first', 'been', 'call', 'who', 'its', 'now',
    'find', 'long', 'down', 'day', 'did', 'get', 'come', 'made', 'may', 'part',
    'over', 'also', 'after', 'only', 'most', 'such', 'should', 'very', 'just',
    'being', 'through', 'where', 'must', 'before', 'between', 'while', 'because',
    'using', 'used', 'within', 'during', 'under', 'both', 'same', 'those', 'here',
  };

  static List<String> _tokenize(String text) {
    return RegExp(r'[a-z0-9\u0980-\u09FF]{3,}')
        .allMatches(text.toLowerCase())
        .map((m) => m.group(0)!)
        .where((w) => !_stopWords.contains(w) && !RegExp(r'^\d+$').hasMatch(w))
        .toList();
  }

  static List<String> _splitSentences(String text) {
    return text
        .replaceAll(RegExp(r'\r?\n+'), ' ')
        .replaceAll(RegExp(r'\s+'), ' ')
        .split(RegExp(r'(?<=[.!?।])\s+'))
        .map((s) => s.trim())
        .where((s) => s.length >= 25 && s.length <= 420)
        .toList();
  }

  static ({int words, int readMin, List<String> keywords}) analyzeStats(String text) {
    final words = text.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).length;
    final freq = <String, int>{};
    for (final w in _tokenize(text)) {
      freq[w] = (freq[w] ?? 0) + 1;
    }
    final sorted = freq.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    return (
      words: words,
      readMin: max(1, (words / 220).ceil()),
      keywords: sorted.take(10).map((e) => e.key).toList(),
    );
  }

  static String localSummarize(String text, {String style = 'executive'}) {
    final stats = analyzeStats(text);
    final sentences = _splitSentences(text);
    if (sentences.isEmpty) return text.trim();

    final freq = <String, int>{};
    for (final s in sentences) {
      for (final w in _tokenize(s)) {
        freq[w] = (freq[w] ?? 0) + 1;
      }
    }
    final maxFreq = max(1, freq.values.fold(0, max));

    final scored = <({int idx, String sentence, double score})>[];
    for (var i = 0; i < sentences.length; i++) {
      final tokens = _tokenize(sentences[i]).toSet();
      if (tokens.isEmpty) continue;
      var sc = tokens.fold(0.0, (acc, t) => acc + (freq[t] ?? 0) / maxFreq) /
          sqrt(tokens.length + 1);
      if (i < 2) sc *= 1.18;
      if (RegExp(r'\b(important|conclusion|summary|result|recommend|therefore|key|must|deadline|action)\b',
              caseSensitive: false)
          .hasMatch(sentences[i])) {
        sc *= 1.2;
      }
      scored.add((idx: i, sentence: sentences[i], score: sc));
    }

    if (style == 'actions') {
      final hits = sentences
          .where((s) => RegExp(r'\b(must|should|need|will|deadline|due|submit|review|complete|prepare|action)\b',
                  caseSensitive: false)
              .hasMatch(s))
          .take(7)
          .toList();
      final list = hits.isNotEmpty
          ? hits
          : (scored..sort((a, b) => b.score.compareTo(a.score))).take(5).map((e) => e.sentence).toList();
      return '### Action Items\n\n${list.map((s) => '- [ ] $s').join('\n')}';
    }

    final pick = style == 'bullets' ? 7 : 5;
    scored.sort((a, b) => b.score.compareTo(a.score));
    final top = scored.take(min(pick, scored.length)).toList()
      ..sort((a, b) => a.idx.compareTo(b.idx));

    if (style == 'bullets') {
      return '### Key Summary Points\n\n${top.map((e) => '- ${e.sentence}').join('\n')}';
    }
    if (style == 'takeaways') {
      final lines = <String>[];
      for (var i = 0; i < top.length; i++) {
        lines.add('**${i + 1}.** ${top[i].sentence}');
      }
      return '### Key Takeaways\n\n${lines.join('\n\n')}\n\n**Topics:** ${stats.keywords.take(7).join(' · ')}';
    }
    if (style == 'eli5') {
      return '### Simple Explanation\n\nMainly about **${stats.keywords.take(4).join(', ')}** (~${stats.words} words).\n\n${top.take(4).map((e) => '- ${e.sentence}').join('\n')}';
    }
    return '### Executive Summary\n\n${top.map((e) => e.sentence).join(' ')}\n\n**Core Themes:** ${stats.keywords.take(7).join(', ')}';
  }

  static String localAnswerQuestion(List<ExtractedPdfPage> pages, String question) {
    final qTokens = _tokenize(question);
    if (qTokens.isEmpty) {
      return 'Ask a specific question with keywords from the document (for example: *What is the deadline?*).';
    }
    final scored = <({int page, String sentence, double score})>[];
    for (final page in pages) {
      for (final s in _splitSentences(page.text)) {
        final st = _tokenize(s).toSet();
        var hits = 0.0;
        for (final qt in qTokens) {
          if (st.contains(qt)) {
            hits += 1;
          } else if (s.toLowerCase().contains(qt)) {
            hits += 0.6;
          }
        }
        if (hits > 0) {
          scored.add((page: page.pageNumber, sentence: s, score: hits / sqrt(qTokens.length)));
        }
      }
    }
    scored.sort((a, b) => b.score.compareTo(a.score));
    final top = scored.take(4).toList();
    if (top.isEmpty) {
      return 'No direct matching passage found offline for **"$question"**. Try other keywords or add a Gemini / OpenAI / Groq API key in AI Settings.';
    }
    return 'Relevant passages from your document:\n\n${top.map((t) => '- ${t.sentence} *(p. ${t.page})*').join('\n')}';
  }

  static StudyKit localGenerateStudyKit(String text) {
    final stats = analyzeStats(text);
    final sentences = _splitSentences(text);
    final keywords = stats.keywords.take(12).toList();
    final flashcards = <StudyFlashcard>[];
    final quiz = <StudyQuizQuestion>[];
    final glossary = <({String term, String definition})>[];
    final usedQuizSentences = <int>{};

    for (final term in keywords) {
      var idx = sentences.indexWhere(
        (s) => !usedQuizSentences.contains(sentences.indexOf(s)) && s.toLowerCase().contains(term) && s.length > 35,
      );
      if (idx == -1) {
        idx = sentences.indexWhere((s) => s.toLowerCase().contains(term) && s.length > 35);
      }
      if (idx == -1) continue;
      final match = sentences[idx];
      final cap = term[0].toUpperCase() + term.substring(1);
      glossary.add((term: cap, definition: match));

      if (flashcards.length < 8) {
        flashcards.add(StudyFlashcard(
          front: 'Explain the role of "$cap" based on the notes.',
          back: match,
        ));
      }

      if (quiz.length < 6 && keywords.length >= 4 && !usedQuizSentences.contains(idx)) {
        final blanked = match.replaceFirst(RegExp('\\b$term\\b', caseSensitive: false), '________');
        if (blanked != match) {
          usedQuizSentences.add(idx);
          final distractors = keywords
              .where((k) => k != term)
              .take(3)
              .map((k) => k[0].toUpperCase() + k.substring(1))
              .toList();
          final options = [cap, ...distractors];
          final rot = quiz.length % options.length;
          final rotated = List.generate(options.length, (i) => options[(i + rot) % options.length]);
          quiz.add(StudyQuizQuestion(
            question: 'Fill in the blank:\n"$blanked"',
            options: rotated,
            correctIndex: rotated.indexOf(cap),
            explanation: match,
          ));
        }
      }
    }

    return StudyKit(flashcards: flashcards, quiz: quiz, glossary: glossary);
  }

  static String localWriterDraft(String mode, String input, String tone) {
    final topic = input.trim().isNotEmpty ? input.trim() : 'the requested topic';
    final dateStr = DateTime.now().toIso8601String().split('T').first;
    return switch (mode) {
      'email' =>
        'Subject: ${topic.length > 60 ? topic.substring(0, 60) : topic}\n\nDear Recipient,\n\nI am writing regarding $topic.\n\nPlease confirm next steps and your preferred timeline at your earliest convenience.\n\nTone: $tone\n\nBest regards,\n[Your Name]',
      'cover-letter' =>
        '$dateStr\n\nDear Hiring Manager,\n\nI am excited to apply for the role involving $topic. With strong hands-on organization and delivery experience, I look forward to contributing to your team.\n\nSincerely,\n[Your Name]',
      'minutes' =>
        '# Meeting Minutes\n\n**Date:** $dateStr\n**Topic:** $topic\n\n## Discussion Points\n- Reviewed current priorities and timeline.\n\n## Action Items\n- [ ] Confirm owners and deliverables',
      'outline' =>
        '# Assignment Outline: $topic\n\n1. **Title & Abstract**\n2. **Introduction**\n3. **Key Concepts / Literature**\n4. **Analysis & Discussion**\n5. **Conclusion**\n6. **References**',
      _ =>
        '${topic.replaceAll(RegExp(r'\s+'), ' ').replaceAll(RegExp(r'\bi\b'), 'I')}\n\n---\n*Add a Gemini, OpenAI, Groq, or OpenRouter key in AI Settings for full generative writing & Bangla/English translation.*',
    };
  }

  /// Calls the configured cloud LLM directly over HTTPS. Returns null when running in Local AI mode.
  static Future<String?> callCloudAi({
    required AiSettings settings,
    required String prompt,
    String systemPrompt = 'You are AllOffice AI, a concise, accurate assistant for students and office staff.',
  }) async {
    if (settings.provider == AiProviderId.local || settings.apiKey.trim().isEmpty) {
      return null;
    }

    final key = settings.apiKey.trim();
    final model = settings.model.trim().isNotEmpty
        ? settings.model.trim()
        : AiSettings.defaultModelFor(settings.provider);

    if (settings.provider == AiProviderId.gemini) {
      final uri = Uri.parse(
        'https://generativelanguage.googleapis.com/v1beta/models/${Uri.encodeComponent(model)}:generateContent?key=${Uri.encodeComponent(key)}',
      );
      final resp = await http
          .post(
            uri,
            headers: {'Content-Type': 'application/json'},
            body: jsonEncode({
              'systemInstruction': {
                'parts': [
                  {'text': systemPrompt}
                ]
              },
              'contents': [
                {
                  'role': 'user',
                  'parts': [
                    {'text': prompt}
                  ]
                }
              ],
              'generationConfig': {'temperature': 0.3, 'maxOutputTokens': 2048},
            }),
          )
          .timeout(const Duration(seconds: 35));

      final data = jsonDecode(resp.body) as Map<String, dynamic>;
      if (resp.statusCode >= 400) {
        throw Exception((data['error']?['message']) ?? 'Gemini API error (${resp.statusCode}).');
      }
      final parts = (data['candidates']?[0]?['content']?['parts'] as List<dynamic>?) ?? [];
      return parts.map((p) => p['text'] ?? '').join().trim();
    }

    final endpoint = switch (settings.provider) {
      AiProviderId.openai => 'https://api.openai.com/v1/chat/completions',
      AiProviderId.groq => 'https://api.groq.com/openai/v1/chat/completions',
      _ => 'https://openrouter.ai/api/v1/chat/completions',
    };

    final resp = await http
        .post(
          Uri.parse(endpoint),
          headers: {
            'Content-Type': 'application/json',
            'Authorization': 'Bearer $key',
          },
          body: jsonEncode({
            'model': model,
            'temperature': 0.3,
            'max_tokens': 2048,
            'messages': [
              {'role': 'system', 'content': systemPrompt},
              {'role': 'user', 'content': prompt},
            ],
          }),
        )
        .timeout(const Duration(seconds: 35));

    final data = jsonDecode(resp.body) as Map<String, dynamic>;
    if (resp.statusCode >= 400) {
      throw Exception((data['error']?['message']) ?? 'AI API error (${resp.statusCode}).');
    }
    return (data['choices']?[0]?['message']?['content'] as String?)?.trim() ?? '';
  }
}
