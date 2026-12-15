"use client";

import { CookPixelSprite } from "@/components/cook/cook-pixel-sprites";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  COOK_PIXEL_SCENE_IDS,
  COOK_PIXEL_SCENES,
  type CookPixelSceneId,
  type CookPixelSceneMeta,
} from "@/lib/cook/pixel-scene";

export function StepPixelScenePicker({
  value,
  inferredScene,
  stepNumber,
  onChange,
}: {
  value?: CookPixelSceneId;
  inferredScene: CookPixelSceneMeta;
  stepNumber: number;
  onChange: (value: CookPixelSceneId | undefined) => void;
}) {
  const activeScene = value ? COOK_PIXEL_SCENES[value] : inferredScene;

  return (
    <div className="flex flex-col gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
      <span>انیمیشن پیکسلی کوک‌مود</span>
      <div className="flex items-center gap-2">
        <div
          className="cook-pixel-stage flex h-9 w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-base border-2 border-border bg-cream"
          title={`${activeScene.labelFa} · ${activeScene.codeTag}`}
        >
          <CookPixelSprite sceneId={activeScene.id} className="block h-full w-full" />
        </div>
        <Select
          value={value ?? "__auto__"}
          onValueChange={(next) =>
            onChange(next === "__auto__" ? undefined : (next as CookPixelSceneId))
          }
        >
          <SelectTrigger
            aria-label={`Cook pixel animation for step ${stepNumber}`}
            className="h-9 min-w-0 flex-1 border-2 border-border bg-cream font-body text-xs"
            dir="rtl"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="font-body text-xs" dir="rtl">
            <SelectItem value="__auto__">
              خودکار ({inferredScene.labelFa})
            </SelectItem>
            {COOK_PIXEL_SCENE_IDS.map((id) => {
              const meta = COOK_PIXEL_SCENES[id];
              return (
                <SelectItem key={id} value={id}>
                  {meta.labelFa} · {meta.codeTag}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
