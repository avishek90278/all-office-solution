import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:open_filex/open_filex.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

class RecentFileEntry {
  final String path;
  final String name;
  final String toolName;
  final int sizeBytes;
  final int timestampMs;

  const RecentFileEntry({
    required this.path,
    required this.name,
    required this.toolName,
    required this.sizeBytes,
    required this.timestampMs,
  });

  Map<String, dynamic> toJson() => {
        'path': path,
        'name': name,
        'toolName': toolName,
        'sizeBytes': sizeBytes,
        'timestampMs': timestampMs,
      };

  factory RecentFileEntry.fromJson(Map<String, dynamic> json) => RecentFileEntry(
        path: json['path'] as String? ?? '',
        name: json['name'] as String? ?? 'document',
        toolName: json['toolName'] as String? ?? 'AllOffice',
        sizeBytes: json['sizeBytes'] as int? ?? 0,
        timestampMs: json['timestampMs'] as int? ?? 0,
      );
}

enum AiProviderId { local, gemini, openai, groq, openrouter }

class AiSettings {
  final AiProviderId provider;
  final String apiKey;
  final String model;

  const AiSettings({
    this.provider = AiProviderId.local,
    this.apiKey = '',
    this.model = 'builtin-nlp',
  });

  static String defaultModelFor(AiProviderId id) => switch (id) {
        AiProviderId.local => 'builtin-nlp',
        AiProviderId.gemini => 'gemini-2.5-flash',
        AiProviderId.openai => 'gpt-4o-mini',
        AiProviderId.groq => 'llama-3.3-70b-versatile',
        AiProviderId.openrouter => 'google/gemini-2.5-flash',
      };

  static String labelFor(AiProviderId id) => switch (id) {
        AiProviderId.local => 'Built-in Local AI (Offline)',
        AiProviderId.gemini => 'Google Gemini',
        AiProviderId.openai => 'OpenAI',
        AiProviderId.groq => 'Groq (Ultra-Fast)',
        AiProviderId.openrouter => 'OpenRouter',
      };

  Map<String, dynamic> toJson() => {
        'provider': provider.name,
        'apiKey': apiKey,
        'model': model,
      };

  factory AiSettings.fromJson(Map<String, dynamic> json) {
    final pName = json['provider'] as String? ?? 'local';
    final provider = AiProviderId.values.firstWhere(
      (e) => e.name == pName,
      orElse: () => AiProviderId.local,
    );
    final rawModel = (json['model'] as String? ?? '').trim();
    return AiSettings(
      provider: provider,
      apiKey: json['apiKey'] as String? ?? '',
      model: rawModel.isNotEmpty ? rawModel : defaultModelFor(provider),
    );
  }
}

class StorageService {
  static const _recentKey = 'alloffice_recent_files_v1';
  static const _themeKey = 'alloffice_dark_mode_v1';
  static const _aiKey = 'alloffice_ai_settings_v1';

  static Future<Directory> getOutputDir() async {
    final base = await getApplicationDocumentsDirectory();
    final dir = Directory(p.join(base.path, 'AllOfficeStudio'));
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  static Future<File> saveOutputFile({
    required Uint8List bytes,
    required String filename,
    required String toolName,
  }) async {
    final dir = await getOutputDir();
    final ext = p.extension(filename);
    final base = p.basenameWithoutExtension(filename);
    var outPath = p.join(dir.path, filename);
    if (await File(outPath).exists()) {
      outPath = p.join(dir.path, '${base}_${DateTime.now().millisecondsSinceEpoch}$ext');
    }
    final file = File(outPath);
    await file.writeAsBytes(bytes, flush: true);

    await addRecentFile(RecentFileEntry(
      path: file.path,
      name: p.basename(file.path),
      toolName: toolName,
      sizeBytes: bytes.length,
      timestampMs: DateTime.now().millisecondsSinceEpoch,
    ));
    return file;
  }

  static Future<void> shareFile(File file, {String? text}) async {
    await SharePlus.instance.share(
      ShareParams(
        files: [XFile(file.path)],
        text: text,
      ),
    );
  }

  static Future<void> openFile(File file) async {
    await OpenFilex.open(file.path);
  }

  static Future<List<RecentFileEntry>> getRecentFiles() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_recentKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .map((e) => RecentFileEntry.fromJson(e as Map<String, dynamic>))
          .where((e) => e.path.isNotEmpty)
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<void> addRecentFile(RecentFileEntry entry) async {
    final prefs = await SharedPreferences.getInstance();
    final current = await getRecentFiles();
    final updated = [entry, ...current.where((e) => e.path != entry.path)].take(40).toList();
    await prefs.setString(_recentKey, jsonEncode(updated.map((e) => e.toJson()).toList()));
  }

  static Future<void> removeRecentFile(String filePath) async {
    final prefs = await SharedPreferences.getInstance();
    final current = await getRecentFiles();
    final updated = current.where((e) => e.path != filePath).toList();
    await prefs.setString(_recentKey, jsonEncode(updated.map((e) => e.toJson()).toList()));
    final f = File(filePath);
    if (await f.exists()) {
      await f.delete().catchError((_) => f);
    }
  }

  static Future<bool> loadDarkMode() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_themeKey) ?? false;
  }

  static Future<void> saveDarkMode(bool isDark) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_themeKey, isDark);
  }

  static Future<AiSettings> loadAiSettings() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_aiKey);
    if (raw == null || raw.isEmpty) return const AiSettings();
    try {
      return AiSettings.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return const AiSettings();
    }
  }

  static Future<void> saveAiSettings(AiSettings settings) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_aiKey, jsonEncode(settings.toJson()));
  }
}
