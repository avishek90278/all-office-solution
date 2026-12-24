import 'package:flutter/material.dart';

import '../services/ai_service.dart';
import '../services/storage_service.dart';
import '../state/app_state.dart';

Future<void> showAiSettingsSheet(BuildContext context) async {
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
    ),
    builder: (ctx) => const _AiSettingsSheet(),
  );
}

class _AiSettingsSheet extends StatefulWidget {
  const _AiSettingsSheet();

  @override
  State<_AiSettingsSheet> createState() => _AiSettingsSheetState();
}

class _AiSettingsSheetState extends State<_AiSettingsSheet> {
  late AiProviderId _provider;
  late TextEditingController _keyCtrl;
  late TextEditingController _modelCtrl;
  bool _testing = false;
  String? _status;
  bool _statusOk = false;

  bool _initialized = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      final cur = AppStateScope.of(context).aiSettings;
      _provider = cur.provider;
      _keyCtrl = TextEditingController(text: cur.apiKey);
      _modelCtrl = TextEditingController(text: cur.model);
      _initialized = true;
    }
  }

  @override
  void dispose() {
    _keyCtrl.dispose();
    _modelCtrl.dispose();
    super.dispose();
  }

  Future<void> _test() async {
    if (_provider == AiProviderId.local) {
      setState(() {
        _statusOk = true;
        _status = 'Built-in Local AI runs offline on your phone — ready right now.';
      });
      return;
    }
    setState(() {
      _testing = true;
      _status = null;
    });
    try {
      final res = await AiService.callCloudAi(
        settings: AiSettings(
          provider: _provider,
          apiKey: _keyCtrl.text.trim(),
          model: _modelCtrl.text.trim(),
        ),
        prompt: 'Reply with the single word: Ready',
      );
      setState(() {
        _statusOk = true;
        _status = 'Connected! Reply: ${res ?? 'OK'}';
      });
    } catch (e) {
      setState(() {
        _statusOk = false;
        _status = e.toString().replaceFirst('Exception: ', '');
      });
    } finally {
      setState(() => _testing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom;
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 16, 20, 20 + bottom),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 4,
                decoration: BoxDecoration(
                  color: Colors.grey.withValues(alpha: 0.35),
                  borderRadius: BorderRadius.circular(2),
                ),
              ),
            ),
            const SizedBox(height: 16),
            const Text('AI Engine Settings', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
            const SizedBox(height: 4),
            Text(
              'API keys are stored only on your device.',
              style: TextStyle(fontSize: 12.5, color: Theme.of(context).textTheme.bodySmall?.color),
            ),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: AiProviderId.values.map((id) {
                final selected = _provider == id;
                return ChoiceChip(
                  label: Text(id == AiProviderId.local ? 'Local (Offline)' : id.name.toUpperCase()),
                  selected: selected,
                  onSelected: (_) {
                    setState(() {
                      _provider = id;
                      _modelCtrl.text = AiSettings.defaultModelFor(id);
                      _status = null;
                    });
                  },
                );
              }).toList(),
            ),
            const SizedBox(height: 16),
            if (_provider != AiProviderId.local) ...[
              TextField(
                controller: _keyCtrl,
                obscureText: true,
                decoration: InputDecoration(
                  labelText: '${AiSettings.labelFor(_provider)} API Key',
                  prefixIcon: const Icon(Icons.key_rounded),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _modelCtrl,
                decoration: const InputDecoration(
                  labelText: 'Model Name',
                  prefixIcon: Icon(Icons.memory_rounded),
                ),
              ),
              const SizedBox(height: 12),
            ],
            if (_status != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(
                  _status!,
                  style: TextStyle(
                    fontSize: 12.5,
                    color: _statusOk ? const Color(0xFF059669) : const Color(0xFFE11D48),
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            Row(
              children: [
                OutlinedButton(
                  onPressed: _testing ? null : _test,
                  child: _testing
                      ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Test'),
                ),
                const Spacer(),
                FilledButton(
                  onPressed: () {
                    final next = AiSettings(
                      provider: _provider,
                      apiKey: _keyCtrl.text.trim(),
                      model: _modelCtrl.text.trim().isEmpty
                          ? AiSettings.defaultModelFor(_provider)
                          : _modelCtrl.text.trim(),
                    );
                    AppStateScope.of(context).updateAiSettings(next);
                    Navigator.pop(context);
                  },
                  child: const Text('Save'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
