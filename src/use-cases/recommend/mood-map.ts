/** Chip mood → cách dựng hàng đợi (mood tag cần có, đường cong năng lượng, khoảng năng lượng ưa thích). Thuần logic, không gọi AI. */
import type { Mood } from "../ai-constants";

export const SHAPES = ["arc", "workout", "focus", "wind-down", "party"] as const;
export type Shape = (typeof SHAPES)[number];

export type MoodPlan = {
  /** Bài mang MỘT trong các mood này là ứng viên chính (mood đầu tiên là chính). */
  moods: Mood[];
  shape: Shape;
  /** Khoảng energy ưa thích (0..1): ngoài khoảng vẫn được chọn nhưng xếp sau (mềm, do `energy` suy từ chữ nên không loại cứng). */
  energyRange: readonly [number, number];
};

const PLANS: Record<Mood, MoodPlan> = {
  energetic: { moods: ["energetic"], shape: "workout", energyRange: [0.6, 1] },
  chill: { moods: ["chill", "dreamy"], shape: "wind-down", energyRange: [0, 0.5] },
  focus: { moods: ["focus", "chill"], shape: "focus", energyRange: [0, 0.45] },
  party: { moods: ["party", "happy", "energetic"], shape: "party", energyRange: [0.6, 1] },
  sad: { moods: ["sad"], shape: "arc", energyRange: [0, 0.55] },
  romantic: { moods: ["romantic"], shape: "arc", energyRange: [0.1, 0.6] },
  nostalgic: { moods: ["nostalgic"], shape: "arc", energyRange: [0.1, 0.6] },
  dreamy: { moods: ["dreamy", "chill"], shape: "arc", energyRange: [0.1, 0.55] },
  happy: { moods: ["happy"], shape: "arc", energyRange: [0.4, 0.9] },
  angry: { moods: ["angry"], shape: "arc", energyRange: [0.6, 1] },
};

export const planForMood = (m: Mood): MoodPlan => PLANS[m];
