/**
 * Deterministic, tasteful muted avatar palette so every user gets a distinct
 * color without harsh neon saturation or identical black squares.
 */
const USER_AVATAR_PALETTE = [
  { bg: 'linear-gradient(135deg, #475569 0%, #334155 100%)', fg: '#F8FAFC' }, // Slate Blue
  { bg: 'linear-gradient(135deg, #5B4B8A 0%, #3E3361 100%)', fg: '#F5F3FF' }, // Muted Violet
  { bg: 'linear-gradient(135deg, #3D6B59 0%, #294A3D 100%)', fg: '#ECFDF5' }, // Sage Green
  { bg: 'linear-gradient(135deg, #7C5C3E 0%, #59412B 100%)', fg: '#FFFBEB' }, // Warm Bronze
  { bg: 'linear-gradient(135deg, #3B5F7A 0%, #274257 100%)', fg: '#F0F9FF' }, // Steel Blue
  { bg: 'linear-gradient(135deg, #6E4A5C 0%, #4E3341 100%)', fg: '#FDF2F8' }, // Dusty Plum
  { bg: 'linear-gradient(135deg, #4D6A6D 0%, #354A4C 100%)', fg: '#F0FDFA' }, // Muted Teal
  { bg: 'linear-gradient(135deg, #5A5E7A 0%, #3E4157 100%)', fg: '#EEF2FF' }, // Cool Indigo
  { bg: 'linear-gradient(135deg, #75544E 0%, #523934 100%)', fg: '#FEF2F2' }, // Clay Rose
  { bg: 'linear-gradient(135deg, #566353 0%, #3B4539 100%)', fg: '#F7FEE7' }, // Olive Slate
];

export function getUserAvatarStyle(seed) {
  const str = String(seed ?? 'user').toLowerCase();
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
  }
  const idx = Math.abs(hash) % USER_AVATAR_PALETTE.length;
  return USER_AVATAR_PALETTE[idx];
}
