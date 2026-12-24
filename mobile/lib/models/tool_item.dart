import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

enum ToolCategory {
  all,
  scan,
  ai,
  organize,
  edit,
  convert,
  security,
  utility,
}

extension ToolCategoryMeta on ToolCategory {
  String get label => switch (this) {
        ToolCategory.all => 'All Tools',
        ToolCategory.scan => 'Scan & OCR',
        ToolCategory.ai => 'AI Studio',
        ToolCategory.organize => 'Organize',
        ToolCategory.edit => 'Edit & Sign',
        ToolCategory.convert => 'Convert',
        ToolCategory.security => 'Security',
        ToolCategory.utility => 'Utilities',
      };
}

class ToolItem {
  final String id;
  final String name;
  final String shortName;
  final String description;
  final ToolCategory category;
  final IconData icon;
  final Color color;
  final String? badge;
  final bool isHybridAi;
  final List<String> tags;

  const ToolItem({
    required this.id,
    required this.name,
    required this.shortName,
    required this.description,
    required this.category,
    required this.icon,
    required this.color,
    this.badge,
    this.isHybridAi = false,
    this.tags = const [],
  });
}

const List<ToolItem> kAllTools = [
  // Scan & OCR
  ToolItem(
    id: 'scanner',
    name: 'CamScanner Studio',
    shortName: 'CamScanner',
    description:
        'Native ML Kit live document scanner, auto-capture, shadow removal, filters & ID/NID A4 card mode.',
    category: ToolCategory.scan,
    icon: Icons.document_scanner_rounded,
    color: AppColors.teal,
    badge: 'Popular',
    tags: ['scan', 'camscanner', 'camera', 'nid', 'id', 'receipt', 'notes'],
  ),
  ToolItem(
    id: 'ocr',
    name: 'OCR PDF & Image',
    shortName: 'OCR',
    description:
        'Extract text offline using on-device Google ML Kit OCR from photos or scanned PDFs. Export TXT, DOCX or searchable PDF.',
    category: ToolCategory.scan,
    icon: Icons.text_fields_rounded,
    color: AppColors.amber,
    badge: 'Popular',
    tags: ['ocr', 'text', 'scan', 'mlkit', 'extract', 'searchable'],
  ),

  // AI Studio
  ToolItem(
    id: 'summarize',
    name: 'AI PDF Summarizer',
    shortName: 'Summarize',
    description:
        'Summarize PDFs, Word docs, or notes into executive briefs, bullet points, takeaways & action items.',
    category: ToolCategory.ai,
    icon: Icons.auto_awesome_rounded,
    color: AppColors.indigo,
    badge: 'AI',
    isHybridAi: true,
    tags: ['ai', 'summary', 'notes', 'report', 'gemini', 'openai'],
  ),
  ToolItem(
    id: 'chat-pdf',
    name: 'AI Chat with PDF',
    shortName: 'Chat PDF',
    description:
        'Ask questions about any PDF or Word doc and get page-cited answers offline or via Gemini/OpenAI/Groq.',
    category: ToolCategory.ai,
    icon: Icons.chat_bubble_outline_rounded,
    color: AppColors.primary,
    badge: 'AI',
    isHybridAi: true,
    tags: ['ai', 'chat', 'qa', 'ask', 'research', 'citation'],
  ),
  ToolItem(
    id: 'study-ai',
    name: 'AI Study & Quiz Kit',
    shortName: 'Study Kit',
    description:
        'Turn lecture PDFs or notes into flip flashcards, scored MCQ quizzes & key term glossaries.',
    category: ToolCategory.ai,
    icon: Icons.school_rounded,
    color: AppColors.emerald,
    badge: 'New',
    isHybridAi: true,
    tags: ['student', 'exam', 'flashcard', 'quiz', 'mcq', 'study'],
  ),
  ToolItem(
    id: 'ai-writer',
    name: 'AI Office Writer',
    shortName: 'AI Writer',
    description:
        'Draft emails, cover letters, meeting minutes & outlines — polish grammar or translate EN ↔ BN.',
    category: ToolCategory.ai,
    icon: Icons.edit_note_rounded,
    color: AppColors.sky,
    badge: 'AI',
    isHybridAi: true,
    tags: ['write', 'email', 'cover letter', 'translate', 'bangla', 'minutes'],
  ),

  // Organize
  ToolItem(
    id: 'merge',
    name: 'Merge PDF',
    shortName: 'Merge',
    description: 'Combine multiple PDFs in custom order with page counts.',
    category: ToolCategory.organize,
    icon: Icons.layers_rounded,
    color: AppColors.rose,
    badge: 'Popular',
    tags: ['merge', 'combine', 'join', 'pdf'],
  ),
  ToolItem(
    id: 'split',
    name: 'Split PDF',
    shortName: 'Split',
    description: 'Extract page ranges into one PDF or split every page into a ZIP.',
    category: ToolCategory.organize,
    icon: Icons.content_cut_rounded,
    color: AppColors.rose,
    tags: ['split', 'extract', 'range', 'zip'],
  ),
  ToolItem(
    id: 'organize',
    name: 'Organize PDF',
    shortName: 'Organize',
    description: 'Reorder, rotate, duplicate, delete pages or add blank sheets visually.',
    category: ToolCategory.organize,
    icon: Icons.grid_view_rounded,
    color: AppColors.indigo,
    tags: ['organize', 'reorder', 'sort', 'delete', 'pages'],
  ),
  ToolItem(
    id: 'compress',
    name: 'Compress PDF',
    shortName: 'Compress',
    description: 'Shrink PDFs with lossless optimization or smart DPI recompression.',
    category: ToolCategory.organize,
    icon: Icons.compress_rounded,
    color: AppColors.emerald,
    badge: 'Popular',
    tags: ['compress', 'reduce', 'shrink', 'size', 'email'],
  ),
  ToolItem(
    id: 'repair',
    name: 'Repair PDF',
    shortName: 'Repair',
    description: 'Rebuild damaged PDF structure and recover readable pages.',
    category: ToolCategory.organize,
    icon: Icons.build_rounded,
    color: AppColors.slate,
    tags: ['repair', 'fix', 'corrupt', 'recover'],
  ),

  // Edit & Sign
  ToolItem(
    id: 'sign',
    name: 'Sign PDF',
    shortName: 'Sign',
    description: 'Draw, type, or upload your signature and drag it onto any page.',
    category: ToolCategory.edit,
    icon: Icons.draw_rounded,
    color: AppColors.primary,
    badge: 'Popular',
    tags: ['sign', 'signature', 'esign', 'contract', 'form'],
  ),
  ToolItem(
    id: 'rotate',
    name: 'Rotate PDF',
    shortName: 'Rotate',
    description: 'Rotate individual pages or the whole document 90°, 180° or 270°.',
    category: ToolCategory.edit,
    icon: Icons.rotate_right_rounded,
    color: AppColors.sky,
    tags: ['rotate', 'orientation', 'turn'],
  ),
  ToolItem(
    id: 'crop',
    name: 'Crop PDF',
    shortName: 'Crop',
    description: 'Trim top, bottom, left and right margins across your PDF.',
    category: ToolCategory.edit,
    icon: Icons.crop_rounded,
    color: AppColors.teal,
    tags: ['crop', 'trim', 'margin', 'borders'],
  ),
  ToolItem(
    id: 'watermark',
    name: 'Watermark PDF',
    shortName: 'Watermark',
    description: 'Stamp custom text watermarks with opacity, angle, color & tiling.',
    category: ToolCategory.edit,
    icon: Icons.branding_watermark_rounded,
    color: AppColors.rose,
    tags: ['watermark', 'stamp', 'confidential', 'draft'],
  ),
  ToolItem(
    id: 'page-numbers',
    name: 'Page Numbers',
    shortName: 'Page #',
    description: 'Add thesis-ready page numbering with 6 positions & skip cover page.',
    category: ToolCategory.edit,
    icon: Icons.format_list_numbered_rounded,
    color: AppColors.amber,
    tags: ['page numbers', 'numbering', 'thesis', 'footer'],
  ),

  // Convert
  ToolItem(
    id: 'img-to-pdf',
    name: 'Images to PDF',
    shortName: 'Img → PDF',
    description: 'Convert photos (JPG/PNG/WebP) into a crisp A4, Letter or Fit PDF.',
    category: ToolCategory.convert,
    icon: Icons.photo_library_rounded,
    color: AppColors.amber,
    tags: ['jpg', 'png', 'webp', 'image', 'photo', 'pdf'],
  ),
  ToolItem(
    id: 'pdf-to-jpg',
    name: 'PDF to JPG / PNG',
    shortName: 'PDF → Img',
    description: 'Render PDF pages to high-resolution images and share singly or as ZIP.',
    category: ToolCategory.convert,
    icon: Icons.image_rounded,
    color: AppColors.sky,
    tags: ['pdf to jpg', 'pdf to png', 'export', 'zip'],
  ),
  ToolItem(
    id: 'office-to-pdf',
    name: 'Office to PDF',
    shortName: 'Office → PDF',
    description: 'Convert Word (.docx), Excel (.xlsx/.csv), PowerPoint (.pptx), MD & TXT to PDF.',
    category: ToolCategory.convert,
    icon: Icons.table_chart_rounded,
    color: AppColors.primary,
    tags: ['word', 'docx', 'excel', 'xlsx', 'csv', 'pptx', 'office'],
  ),
  ToolItem(
    id: 'pdf-to-word',
    name: 'PDF to Word (.docx)',
    shortName: 'PDF → Word',
    description: 'Convert PDFs into editable Word (.docx) documents with optional ML Kit OCR.',
    category: ToolCategory.convert,
    icon: Icons.description_rounded,
    color: AppColors.indigo,
    tags: ['pdf to word', 'docx', 'editable', 'convert'],
  ),
  ToolItem(
    id: 'html-to-pdf',
    name: 'Docs & Templates',
    shortName: 'Templates',
    description: 'Create PDFs from Markdown, Resume/CV, Invoice, Assignment Cover or Minutes.',
    category: ToolCategory.convert,
    icon: Icons.article_rounded,
    color: AppColors.teal,
    badge: 'New',
    isHybridAi: true,
    tags: ['markdown', 'html', 'resume', 'cv', 'invoice', 'cover', 'template'],
  ),

  // Security
  ToolItem(
    id: 'protect',
    name: 'Protect PDF',
    shortName: 'Protect',
    description: 'Encrypt PDFs offline with real AES-256 password protection.',
    category: ToolCategory.security,
    icon: Icons.lock_rounded,
    color: AppColors.slate,
    badge: 'Pro',
    tags: ['protect', 'encrypt', 'password', 'lock', 'aes'],
  ),
  ToolItem(
    id: 'unlock',
    name: 'Unlock PDF',
    shortName: 'Unlock',
    description: 'Remove password protection from PDFs you own with your password.',
    category: ToolCategory.security,
    icon: Icons.lock_open_rounded,
    color: AppColors.emerald,
    tags: ['unlock', 'decrypt', 'remove password'],
  ),

  // Utilities
  ToolItem(
    id: 'image-tools',
    name: 'Image KB Compressor',
    shortName: 'Image Studio',
    description: 'Hit exact KB limits for job/exam portals, resize & convert JPG/PNG.',
    category: ToolCategory.utility,
    icon: Icons.tune_rounded,
    color: AppColors.emerald,
    badge: 'New',
    tags: ['image', 'compress', 'kb', 'passport', 'resize', 'exam', 'job'],
  ),
  ToolItem(
    id: 'qr',
    name: 'QR Code Studio',
    shortName: 'QR Studio',
    description: 'Generate custom QR codes for URLs, Wi-Fi, Contact Cards & Text.',
    category: ToolCategory.utility,
    icon: Icons.qr_code_2_rounded,
    color: AppColors.slate,
    tags: ['qr', 'wifi', 'vcard', 'barcode', 'share'],
  ),
];

ToolItem getToolById(String id) => kAllTools.firstWhere((t) => t.id == id);
