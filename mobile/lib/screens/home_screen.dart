import 'dart:io';

import 'package:flutter/material.dart';

import '../models/tool_item.dart';
import '../services/format_utils.dart';
import '../services/storage_service.dart';
import '../state/app_state.dart';
import '../theme/app_theme.dart';
import '../widgets/ai_settings_sheet.dart';
import 'ai_screens.dart';
import 'convert_screens.dart';
import 'edit_screens.dart';
import 'ocr_screen.dart';
import 'organize_screens.dart';
import 'scanner_screen.dart';
import 'security_utility_screens.dart';

Widget buildToolScreen(String id) => switch (id) {
      'scanner' => const ScannerScreen(),
      'ocr' => const OcrScreen(),
      'summarize' => const SummarizeScreen(),
      'chat-pdf' => const ChatPdfScreen(),
      'study-ai' => const StudyAiScreen(),
      'ai-writer' => const AiWriterScreen(),
      'merge' => const MergeScreen(),
      'split' => const SplitScreen(),
      'organize' => const OrganizeScreen(),
      'compress' => const CompressScreen(),
      'repair' => const RepairScreen(),
      'sign' => const SignScreen(),
      'rotate' => const RotateScreen(),
      'crop' => const CropScreen(),
      'watermark' => const WatermarkScreen(),
      'page-numbers' => const PageNumbersScreen(),
      'img-to-pdf' => const ImgToPdfScreen(),
      'pdf-to-jpg' => const PdfToJpgScreen(),
      'office-to-pdf' => const OfficeToPdfScreen(),
      'pdf-to-word' => const PdfToWordScreen(),
      'html-to-pdf' => const TemplatesToPdfScreen(),
      'protect' => const ProtectScreen(),
      'unlock' => const UnlockScreen(),
      'image-tools' => const ImageToolsScreen(),
      'qr' => const QrScreen(),
      _ => const ScannerScreen(),
    };

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    return Scaffold(
      body: IndexedStack(
        index: _tabIndex,
        children: [
          const _ToolsTab(),
          const ScannerScreen(),
          _FilesTab(onOpenScanner: () => setState(() => _tabIndex = 1)),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tabIndex,
        onDestinationSelected: (idx) {
          setState(() => _tabIndex = idx);
          if (idx == 2) appState.refreshRecentFiles();
        },
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.grid_view_outlined),
            selectedIcon: Icon(Icons.grid_view_rounded),
            label: 'Tools',
          ),
          NavigationDestination(
            icon: Icon(Icons.document_scanner_outlined),
            selectedIcon: Icon(Icons.document_scanner_rounded),
            label: 'Scan',
          ),
          NavigationDestination(
            icon: Icon(Icons.folder_outlined),
            selectedIcon: Icon(Icons.folder_rounded),
            label: 'Files',
          ),
        ],
      ),
    );
  }
}

class _ToolsTab extends StatefulWidget {
  const _ToolsTab();
  @override
  State<_ToolsTab> createState() => _ToolsTabState();
}

class _ToolsTabState extends State<_ToolsTab> {
  ToolCategory _category = ToolCategory.all;
  String _query = '';

  List<ToolItem> get _filtered {
    final q = _query.trim().toLowerCase();
    return kAllTools.where((t) {
      if (_category != ToolCategory.all && t.category != _category) return false;
      if (q.isEmpty) return true;
      return t.name.toLowerCase().contains(q) ||
          t.description.toLowerCase().contains(q) ||
          t.tags.any((tag) => tag.contains(q));
    }).toList();
  }

  void _openTool(ToolItem tool) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => buildToolScreen(tool.id)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final tools = _filtered;

    return Scaffold(
      appBar: AppBar(
        title: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: isDark ? AppColors.primaryDark : AppColors.primary,
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Icon(Icons.layers_rounded, color: Colors.white, size: 19),
            ),
            const SizedBox(width: 10),
            const Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('AllOffice Studio', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                Text(
                  'PDF · SCAN · AI',
                  style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w600, letterSpacing: 1.1, color: Colors.grey),
                ),
              ],
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'AI Settings',
            icon: Icon(
              Icons.auto_awesome_rounded,
              color: appState.aiSettings.provider != AiProviderId.local ? AppColors.primaryDark : null,
            ),
            onPressed: () => showAiSettingsSheet(context),
          ),
          IconButton(
            tooltip: 'Toggle theme',
            icon: Icon(appState.darkMode ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
            onPressed: appState.toggleDarkMode,
          ),
        ],
      ),
      body: CustomScrollView(
        slivers: [
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
            sliver: SliverToBoxAdapter(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextField(
                    onChanged: (v) => setState(() => _query = v),
                    decoration: const InputDecoration(
                      hintText: 'Search 25 tools (scan, OCR, merge, quiz)...',
                      prefixIcon: Icon(Icons.search_rounded),
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (_query.isEmpty && _category == ToolCategory.all) ...[
                    Row(
                      children: [
                        Expanded(
                          child: _QuickCard(
                            title: 'CamScanner',
                            subtitle: 'ML Kit + ID A4',
                            icon: Icons.document_scanner_rounded,
                            color: AppColors.teal,
                            onTap: () => _openTool(getToolById('scanner')),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _QuickCard(
                            title: 'AI Study Kit',
                            subtitle: 'Notes → Quiz',
                            icon: Icons.school_rounded,
                            color: AppColors.indigo,
                            onTap: () => _openTool(getToolById('study-ai')),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                  ],
                  SizedBox(
                    height: 38,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: ToolCategory.values.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 8),
                      itemBuilder: (_, idx) {
                        final cat = ToolCategory.values[idx];
                        final selected = cat == _category;
                        return ChoiceChip(
                          label: Text(cat.label),
                          selected: selected,
                          onSelected: (_) => setState(() => _category = cat),
                        );
                      },
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
              ),
            ),
          ),
          if (tools.isEmpty)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: Center(child: Text('No tools matched your search.')),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
              sliver: SliverGrid(
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 10,
                  crossAxisSpacing: 10,
                  childAspectRatio: 1.06,
                ),
                delegate: SliverChildBuilderDelegate(
                  (_, idx) => _ToolGridCard(tool: tools[idx], onTap: () => _openTool(tools[idx])),
                  childCount: tools.length,
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _QuickCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _QuickCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: color.withValues(alpha: 0.3)),
        ),
        child: Row(
          children: [
            Icon(icon, color: color, size: 24),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(title, style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5, color: color)),
                  Text(subtitle, style: const TextStyle(fontSize: 11)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ToolGridCard extends StatelessWidget {
  final ToolItem tool;
  final VoidCallback onTap;

  const _ToolGridCard({required this.tool, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).textTheme.bodySmall?.color?.withValues(alpha: 0.72);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(9),
                    decoration: BoxDecoration(
                      color: tool.color.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(11),
                    ),
                    child: Icon(tool.icon, color: tool.color, size: 21),
                  ),
                  const Spacer(),
                  if (tool.badge != null)
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                      decoration: BoxDecoration(
                        color: tool.color.withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Text(
                        tool.badge!.toUpperCase(),
                        style: TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, color: tool.color),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                tool.name,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              Expanded(
                child: Text(
                  tool.description,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 11.5, height: 1.32, color: muted),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _FilesTab extends StatelessWidget {
  final VoidCallback onOpenScanner;
  const _FilesTab({required this.onOpenScanner});

  @override
  Widget build(BuildContext context) {
    final appState = AppStateScope.of(context);
    final files = appState.recentFiles;

    return Scaffold(
      appBar: AppBar(title: const Text('Saved Files')),
      body: files.isEmpty
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.folder_open_rounded, size: 56, color: Colors.grey.withValues(alpha: 0.5)),
                    const SizedBox(height: 12),
                    const Text('No saved documents yet', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 6),
                    const Text(
                      'Scanned PDFs, compressed files, and converted Office documents appear here for instant sharing.',
                      textAlign: TextAlign.center,
                      style: TextStyle(fontSize: 13, color: Colors.grey),
                    ),
                    const SizedBox(height: 16),
                    FilledButton.icon(
                      onPressed: onOpenScanner,
                      icon: const Icon(Icons.document_scanner_rounded),
                      label: const Text('Scan First Document'),
                    ),
                  ],
                ),
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: files.length,
              separatorBuilder: (_, __) => const SizedBox(height: 8),
              itemBuilder: (_, idx) {
                final entry = files[idx];
                final file = File(entry.path);
                return Card(
                  child: ListTile(
                    onTap: () => StorageService.openFile(file),
                    leading: Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppColors.primary.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.description_rounded, color: AppColors.primary),
                    ),
                    title: Text(entry.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('${entry.toolName} · ${formatBytes(entry.sizeBytes)} · ${timeAgo(entry.timestampMs)}', style: const TextStyle(fontSize: 11.5)),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(
                          icon: const Icon(Icons.share_rounded, size: 19),
                          onPressed: () => StorageService.shareFile(file),
                        ),
                        IconButton(
                          icon: const Icon(Icons.delete_outline_rounded, size: 19, color: Color(0xFFE11D48)),
                          onPressed: () => appState.deleteRecentFile(entry.path),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
