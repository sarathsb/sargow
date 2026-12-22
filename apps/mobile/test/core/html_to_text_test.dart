import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/ui/vm_widgets.dart';

void main() {
  test('plain text is left alone', () {
    expect(htmlToText('No tags here'), 'No tags here');
  });

  test('tags are removed, paragraphs and list items keep their breaks', () {
    final out = htmlToText('<h2>Title</h2><p>One &amp; two</p><ul><li>a</li><li>b</li></ul>');
    expect(out, 'Title\n\nOne & two\n\n• a\n• b');
  });

  test('line breaks become new lines and scripts are dropped', () {
    expect(htmlToText('a<br/>b<script>alert(1)</script>'), 'a\nb');
  });

  test('a localized body is picked, then cleaned', () {
    expect(vmNoteText({'en': '<p>Hi</p>', 'ml': '<p>ഹായ്</p>'}, ml: true), 'ഹായ്');
  });
}
