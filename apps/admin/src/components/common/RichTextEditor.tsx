import Link from '@tiptap/extension-link';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  BoldIcon,
  Heading2Icon,
  Heading3Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  Redo2Icon,
  Undo2Icon,
} from 'lucide-react';
import { useEffect } from 'react';
import { cn } from '@/lib/utils';

/** Rich text (HTML) for notes and articles: headings, lists, quotes and links. */
export function RichTextEditor({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (html: string) => void;
  label: string;
  placeholder?: string;
}) {
  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] } }), Link.configure({ openOnClick: false, autolink: true })],
    content: value,
    editorProps: {
      attributes: {
        'aria-label': label,
        'aria-multiline': 'true',
        role: 'textbox',
        'data-placeholder': placeholder ?? '',
        class:
          'rich-text min-h-48 max-w-none px-3 py-2 text-sm outline-none [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_h2]:mt-3 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mt-2 [&_h3]:font-bold [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5',
      },
    },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? '' : e.getHTML()),
  });

  // Keep in sync when the value is replaced from outside (load, restore draft).
  useEffect(() => {
    if (editor && value !== (editor.isEmpty ? '' : editor.getHTML())) {
      editor.commands.setContent(value || '', false);
    }
  }, [editor, value]);

  if (!editor) return <div className="min-h-56 rounded-md border bg-card" />;

  const btn = (on: boolean, title: string, run: () => void, Icon: typeof BoldIcon) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={on}
      onClick={run}
      className={cn(
        'rounded p-1.5 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring',
        on && 'bg-accent text-foreground',
      )}
    >
      <Icon className="size-4" />
    </button>
  );
  const c = () => editor.chain().focus();
  return (
    <div className="overflow-hidden rounded-md border border-input bg-card focus-within:border-ring">
      <div className="flex flex-wrap gap-0.5 border-b bg-muted/50 p-1" role="toolbar" aria-label={`${label} formatting`}>
        {btn(editor.isActive('bold'), 'Bold', () => c().toggleBold().run(), BoldIcon)}
        {btn(editor.isActive('italic'), 'Italic', () => c().toggleItalic().run(), ItalicIcon)}
        {btn(editor.isActive('heading', { level: 2 }), 'Heading', () => c().toggleHeading({ level: 2 }).run(), Heading2Icon)}
        {btn(editor.isActive('heading', { level: 3 }), 'Subheading', () => c().toggleHeading({ level: 3 }).run(), Heading3Icon)}
        {btn(editor.isActive('bulletList'), 'Bulleted list', () => c().toggleBulletList().run(), ListIcon)}
        {btn(editor.isActive('orderedList'), 'Numbered list', () => c().toggleOrderedList().run(), ListOrderedIcon)}
        {btn(editor.isActive('blockquote'), 'Quote', () => c().toggleBlockquote().run(), QuoteIcon)}
        {btn(editor.isActive('link'), 'Link', () => {
          const prev = editor.getAttributes('link').href as string | undefined;
          const url = window.prompt('Link address (https://…)', prev ?? 'https://');
          if (url === null) return;
          if (!url) c().unsetLink().run();
          else if (/^https?:\/\//.test(url)) c().extendMarkRange('link').setLink({ href: url }).run();
        }, LinkIcon)}
        <span className="mx-1 w-px bg-border" />
        {btn(false, 'Undo', () => c().undo().run(), Undo2Icon)}
        {btn(false, 'Redo', () => c().redo().run(), Redo2Icon)}
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
