import { z } from "zod";

const interactionImage = z
  .string()
  .max(3000000)
  .regex(/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$|^$/i)
  .optional()
const dialogue = z.object({
  name: z.string().min(1).max(80),
  x: z.number().min(3).max(97),
  y: z.number().min(3).max(97),
  voice: z.string().max(300).optional(),
  rate: z.number().min(0.5).max(2).optional(),
  pitch: z.number().min(0.5).max(2).optional(),
  topics: z
    .array(
      z.object({
        question: z.string().min(1).max(240),
        answer: z.string().min(1).max(2000),
        clue: z.string().max(100).optional(),
      }),
    )
    .min(1)
    .max(32),
});
const position = z.object({ x: z.number().finite(), y: z.number().finite() });
const media = z.object({
  reference: z
    .object({
      type: z.enum(["asset", "media"]),
      id: z.string().min(1).max(200),
    })
    .nullable()
    .optional(),
  name: z.string().max(1000),
  kind: z.enum(["video", "image", "demo"]),
  url: z
    .string()
    .max(10000)
    .nullable()
    .optional()
    .refine(
      (value) => !value || /^(https?:|blob:|\.\.?\/)/i.test(value),
      "不支持的媒体地址",
    ),
  gradient: z.string().max(2000).nullable().optional(),
  desc: z.string().max(5000).nullable().optional(),
});
const choice = z.object({
  id: z.string().min(1).max(200),
  label: z.string().max(5000),
  gesture: z.enum(["click", "repeat", "hold", "swipe", "panorama", "delivery", "fishing", "rhythm", "anywhere", "trace", "points", "dodge", "quiz", "auto", "photo", "puzzle", "inspect", "scene", "chase", "note", "map", "lock"]).optional(),
  timeLimit: z.number().min(0).max(60).optional(),
  guide: z.boolean().optional(),
  readout: z.boolean().optional(),
  direction: z.enum(["left","right","up","down"]).optional(),
  periodMs: z.number().int().min(500).max(60000).optional(),
  prompt: z.string().max(200).optional(),
  answers: z.string().max(300).optional(),
  correctIndex: z.number().int().min(0).max(3).optional(),
  code: z.string().max(60).optional(),
  swipeAngle: z.number().int().min(0).max(359).optional(),
  videoMode: z.enum(["free","pause"]).optional(),
  failTarget: z.string().max(200).optional(),
  clickCount: z.number().int().min(2).max(10).optional(),
  holdMs: z.number().int().min(500).max(3000).optional(),
  requiresClue: z.string().max(100).optional(),
  targetNodeId: z.string().nullable().optional(),
  style: z.string().max(100).optional(),
  position: position.optional(),
  widthPct: z.number().finite().min(1).max(100).optional(),
  heightPct: z.number().finite().min(0).max(100).optional(),
  rotation: z.number().finite().min(-180).max(180).optional(),
  radius: z.number().finite().min(0).max(200).optional(),
  backgroundColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$|^$/i)
    .optional(),
  textColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$|^$/i)
    .optional(),
  deliveryArea: z.object({left:z.number().min(0).max(95),top:z.number().min(0).max(95),width:z.number().min(5).max(100),height:z.number().min(5).max(100)}).optional(),
  panoramaPosition: z.object({yaw:z.number().min(-180).max(180),pitch:z.number().min(-89).max(89),prompt:z.string().max(120),seconds:z.number().min(0).max(3600)}).nullable().optional(),
  coveragePercent: z.number().int().min(1).max(100).optional(),
  requiredViews: z.array(z.object({yaw:z.number().min(-180).max(180),pitch:z.number().min(-89).max(89)})).max(32).optional(),
  panoramaImage: z
    .string()
    .max(3000000)
    .regex(/^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=]+$|^$/i)
    .optional(),
  buttonImage: interactionImage,
  deliveryImage: interactionImage,
  fontScale: z.number().finite().min(0.1).max(10).optional(),
  opacity: z.number().min(0).max(1).optional(),
  accentColor: z.string().max(100).nullable().optional(),
  pauseOnAppear: z.boolean().optional(),
  atSeconds: z.number().finite().nonnegative().optional(),
  timing: z.enum(["ended", "last3s", "always", "at"]).optional(),
});
const story = z.object({
  meta: z
    .object({
      formatVersion: z.number().int().min(1).max(2).optional(),
      startNodeId: z.string().nullable().optional(),
    })
    .optional(),
  passages: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        title: z.string().max(5000),
        isStart: z.boolean().optional(),
        position: position.optional(),
        size: z
          .object({
            width: z.number().finite().positive().max(5000),
            height: z.number().finite().positive().max(5000),
          })
          .optional(),
        media: media.nullable().optional(),
        dialogue: dialogue.optional(),
        choices: z.array(choice).max(1000).default([]),
      }),
    )
    .max(1000),
});
export function parseStoryBlueprint(value: unknown) {
  const parsed = story.parse(value);
  const ids = new Set(parsed.passages.map((node) => node.id));
  if (ids.size !== parsed.passages.length) throw new Error("分支标识重复");
  const choiceIds = new Set<string>();
  for (const node of parsed.passages)
    for (const option of node.choices) {
      if (choiceIds.has(option.id)) throw new Error("按钮标识重复");
      choiceIds.add(option.id);
      if (option.targetNodeId && !ids.has(option.targetNodeId))
        throw new Error("连线目标不存在");
    }
  if (parsed.meta?.startNodeId && !ids.has(parsed.meta.startNodeId))
    throw new Error("起点不存在");
  return parsed;
}
