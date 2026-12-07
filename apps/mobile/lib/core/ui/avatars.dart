/// Preset avatars (FR-LDR-03). The ids must match the API's users/avatars.ts.
/// There are no photo uploads, so a child's face never reaches a leaderboard.
const kAvatars = <(String, String)>[
  ('owl', '🦉'),
  ('tiger', '🐯'),
  ('elephant', '🐘'),
  ('peacock', '🦚'),
  ('dolphin', '🐬'),
  ('lion', '🦁'),
  ('panda', '🐼'),
  ('fox', '🦊'),
  ('turtle', '🐢'),
  ('bee', '🐝'),
  ('butterfly', '🦋'),
  ('penguin', '🐧'),
];

/// The picture for an avatar id, or null when unset or unknown.
String? avatarEmoji(String? id) {
  if (id == null) return null;
  for (final (key, emoji) in kAvatars) {
    if (key == id) return emoji;
  }
  return null;
}
