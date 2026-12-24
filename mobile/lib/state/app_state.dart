import 'package:flutter/material.dart';
import '../services/storage_service.dart';

class AppState extends ChangeNotifier {
  bool _darkMode = false;
  AiSettings _aiSettings = const AiSettings();
  List<RecentFileEntry> _recentFiles = [];

  bool get darkMode => _darkMode;
  AiSettings get aiSettings => _aiSettings;
  List<RecentFileEntry> get recentFiles => _recentFiles;

  Future<void> init() async {
    _darkMode = await StorageService.loadDarkMode();
    _aiSettings = await StorageService.loadAiSettings();
    _recentFiles = await StorageService.getRecentFiles();
    notifyListeners();
  }

  Future<void> toggleDarkMode() async {
    _darkMode = !_darkMode;
    await StorageService.saveDarkMode(_darkMode);
    notifyListeners();
  }

  Future<void> updateAiSettings(AiSettings next) async {
    _aiSettings = next;
    await StorageService.saveAiSettings(next);
    notifyListeners();
  }

  Future<void> refreshRecentFiles() async {
    _recentFiles = await StorageService.getRecentFiles();
    notifyListeners();
  }

  Future<void> deleteRecentFile(String path) async {
    await StorageService.removeRecentFile(path);
    await refreshRecentFiles();
  }
}

class AppStateScope extends InheritedNotifier<AppState> {
  const AppStateScope({
    super.key,
    required AppState state,
    required super.child,
  }) : super(notifier: state);

  static AppState of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<AppStateScope>();
    assert(scope != null, 'No AppStateScope found in context.');
    return scope!.notifier!;
  }
}
