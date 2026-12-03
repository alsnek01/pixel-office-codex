/** Local character sources, read once per session. */
export const OVERRIDE_DIR = '.claude/pixel-office/override-characters'
export const CHARACTER_SHEET_FILE = 'characters.png'
export const CHARACTER_ID = /^[a-z][a-z0-9_-]{0,47}$/

// Four pixels per room unit, with padding for hair, outlines and walking feet.
// The existing sprite origin stays (0, 0); its feet remain at (8, 21).
export const SHEET = { cellWidth: 72, cellHeight: 96, width: 720, height: 1152, scale: 4, left: -1, top: -2, center: 36, baseline: 92 } as const
export const COLUMNS = ['claude', 'plain', 'opus', 'fable', 'sonnet', 'haiku', 'codex', 'janitor', 'extra1', 'extra2'] as const
export const POSES = ['fS', 'fA', 'fB', 'bS', 'bA', 'bB', 'sS', 'sA', 'kB', 'kF', 'kS', 'rd'] as const
// Optional append-only expression rows; existing twelve rows keep their indices.
export const HAPPY_ROWS: Readonly<Partial<Record<SheetPose, number>>> = { kF: 12, kS: 13, fS: 14 }
export const SHEET_MAX_ROWS = 15
export const POSE_NAMES = ['정면 대기', '정면 걷기 A', '정면 걷기 B', '뒷면 대기', '뒷면 걷기 A', '뒷면 걷기 B', '오른쪽 대기', '오른쪽 걷기', '책상 타이핑 (뒤)', '휴식 착석 (앞)', '오른쪽 착석', '책 들기 (앞)'] as const
export type SheetPose = typeof POSES[number]
