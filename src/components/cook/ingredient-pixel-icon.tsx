import type { IngredientPixelId } from "@/lib/cook/ingredient-pixel";

/**
 * 24 crisp 16×16 pixel-art ingredient icons rendered with zero external assets
 * and BYTE's shared `--px-*` light/dark palette tokens.
 */

function PixelFlour() {
  return (
    <g>
      <rect x={4} y={3} width={8} height={10} fill="var(--px-outline)" />
      <rect x={5} y={2} width={6} height={2} fill="var(--px-outline)" />
      <rect x={5} y={4} width={6} height={8} fill="var(--px-ceramic)" />
      <rect x={5} y={9} width={6} height={3} fill="var(--px-ceramic-lo)" />
      <rect x={6} y={5} width={4} height={3} fill="var(--px-dough)" />
      <rect x={7} y={6} width={2} height={1} fill="var(--px-wood)" />
    </g>
  );
}

function PixelWater() {
  return (
    <g>
      <rect x={7} y={2} width={2} height={2} fill="var(--px-outline)" />
      <rect x={6} y={4} width={4} height={2} fill="var(--px-outline)" />
      <rect x={4} y={6} width={8} height={6} fill="var(--px-outline)" />
      <rect x={5} y={12} width={6} height={2} fill="var(--px-outline)" />
      <rect x={5} y={6} width={6} height={6} fill="var(--px-water)" />
      <rect x={7} y={4} width={2} height={2} fill="var(--px-water)" />
      <rect x={6} y={7} width={2} height={3} fill="var(--px-water-hi)" />
    </g>
  );
}

function PixelMilk() {
  return (
    <g>
      <rect x={5} y={2} width={6} height={2} fill="var(--px-outline)" />
      <rect x={4} y={4} width={8} height={10} fill="var(--px-outline)" />
      <rect x={5} y={5} width={6} height={8} fill="var(--px-ceramic)" />
      <rect x={5} y={8} width={6} height={3} fill="var(--px-water)" />
      <rect x={6} y={5} width={2} height={3} fill="var(--px-water-hi)" />
    </g>
  );
}

function PixelButter() {
  return (
    <g>
      <rect x={2} y={10} width={12} height={3} fill="var(--px-outline)" />
      <rect x={3} y={11} width={10} height={1} fill="var(--px-ceramic)" />
      <rect x={4} y={5} width={8} height={6} fill="var(--px-outline)" />
      <rect x={5} y={6} width={6} height={4} fill="var(--px-flame-3)" />
      <rect x={5} y={6} width={4} height={2} fill="var(--px-dough-hi)" />
      <rect x={8} y={8} width={3} height={2} fill="var(--px-flame-2)" />
    </g>
  );
}

function PixelOil() {
  return (
    <g>
      <rect x={7} y={2} width={2} height={2} fill="var(--px-outline)" />
      <rect x={6} y={4} width={4} height={2} fill="var(--px-outline)" />
      <rect x={4} y={6} width={8} height={8} fill="var(--px-outline)" />
      <rect x={5} y={7} width={6} height={6} fill="var(--px-flame-2)" />
      <rect x={6} y={8} width={2} height={4} fill="var(--px-flame-3)" />
      <rect x={7} y={3} width={2} height={2} fill="var(--px-wood)" />
    </g>
  );
}

function PixelEgg() {
  return (
    <g>
      <rect x={6} y={2} width={4} height={2} fill="var(--px-outline)" />
      <rect x={5} y={4} width={6} height={2} fill="var(--px-outline)" />
      <rect x={4} y={6} width={8} height={6} fill="var(--px-outline)" />
      <rect x={5} y={12} width={6} height={2} fill="var(--px-outline)" />
      <rect x={5} y={5} width={6} height={7} fill="var(--px-dough-hi)" />
      <rect x={6} y={3} width={4} height={9} fill="var(--px-dough)" />
      <rect x={6} y={5} width={2} height={3} fill="var(--px-ceramic)" />
    </g>
  );
}

function PixelSalt() {
  return (
    <g>
      <rect x={5} y={2} width={6} height={3} fill="var(--px-outline)" />
      <rect x={6} y={3} width={4} height={1} fill="var(--px-metal-hi)" />
      <rect x={4} y={5} width={8} height={9} fill="var(--px-outline)" />
      <rect x={5} y={6} width={6} height={7} fill="var(--px-water-hi)" opacity="0.45" />
      <rect x={5} y={8} width={6} height={5} fill="var(--px-ceramic)" />
      <rect x={6} y={9} width={2} height={2} fill="var(--px-ceramic-lo)" />
    </g>
  );
}

function PixelSugar() {
  return (
    <g>
      <rect x={3} y={7} width={10} height={6} fill="var(--px-outline)" />
      <rect x={4} y={8} width={8} height={4} fill="var(--px-brand)" />
      <rect x={5} y={5} width={6} height={3} fill="var(--px-outline)" />
      <rect x={6} y={6} width={4} height={2} fill="var(--px-ceramic)" />
      <rect x={7} y={5} width={2} height={1} fill="var(--px-dough-hi)" />
    </g>
  );
}

function PixelYeast() {
  return (
    <g>
      <rect x={4} y={6} width={8} height={7} fill="var(--px-outline)" />
      <rect x={5} y={4} width={6} height={2} fill="var(--px-outline)" />
      <rect x={5} y={7} width={6} height={5} fill="var(--px-dough)" />
      <rect x={6} y={5} width={4} height={2} fill="var(--px-dough-hi)" />
      <rect x={6} y={9} width={1} height={1} fill="var(--px-wood)" />
      <rect x={9} y={8} width={1} height={1} fill="var(--px-wood)" />
      <rect x={7} y={10} width={2} height={1} fill="var(--px-dough-lo)" />
    </g>
  );
}

function PixelSpice() {
  return (
    <g>
      <rect x={3} y={8} width={10} height={5} fill="var(--px-outline)" />
      <rect x={4} y={9} width={8} height={3} fill="var(--px-wood)" />
      <rect x={5} y={5} width={6} height={4} fill="var(--px-outline)" />
      <rect x={6} y={6} width={4} height={3} fill="var(--px-flame-1)" />
      <rect x={7} y={5} width={2} height={1} fill="var(--px-flame-2)" />
    </g>
  );
}

function PixelHerb() {
  return (
    <g>
      <rect x={7} y={8} width={2} height={6} fill="var(--px-outline)" />
      <rect x={3} y={4} width={5} height={5} fill="var(--px-outline)" />
      <rect x={8} y={3} width={5} height={5} fill="var(--px-outline)" />
      <rect x={4} y={5} width={3} height={3} fill="var(--px-herb)" />
      <rect x={9} y={4} width={3} height={3} fill="var(--px-herb)" />
      <rect x={5} y={5} width={2} height={1} fill="var(--px-herb-hi)" />
      <rect x={10} y={4} width={2} height={1} fill="var(--px-herb-hi)" />
    </g>
  );
}

function PixelOnion() {
  return (
    <g>
      <rect x={7} y={2} width={2} height={2} fill="var(--px-herb)" />
      <rect x={5} y={4} width={6} height={2} fill="var(--px-outline)" />
      <rect x={3} y={6} width={10} height={6} fill="var(--px-outline)" />
      <rect x={5} y={12} width={6} height={2} fill="var(--px-outline)" />
      <rect x={4} y={6} width={8} height={6} fill="#a855f7" />
      <rect x={6} y={5} width={4} height={7} fill="#c084fc" />
      <rect x={5} y={7} width={2} height={3} fill="#e9d5ff" />
    </g>
  );
}

function PixelGarlic() {
  return (
    <g>
      <rect x={7} y={2} width={2} height={2} fill="var(--px-outline)" />
      <rect x={5} y={4} width={6} height={2} fill="var(--px-outline)" />
      <rect x={3} y={6} width={10} height={6} fill="var(--px-outline)" />
      <rect x={5} y={12} width={6} height={2} fill="var(--px-outline)" />
      <rect x={4} y={7} width={8} height={4} fill="var(--px-ceramic)" />
      <rect x={6} y={5} width={4} height={7} fill="var(--px-dough-hi)" />
      <rect x={7} y={6} width={1} height={5} fill="var(--px-ceramic-lo)" />
    </g>
  );
}

function PixelTomato() {
  return (
    <g>
      <rect x={6} y={2} width={4} height={2} fill="var(--px-herb-hi)" />
      <rect x={4} y={4} width={8} height={2} fill="var(--px-outline)" />
      <rect x={3} y={5} width={10} height={7} fill="var(--px-outline)" />
      <rect x={4} y={12} width={8} height={2} fill="var(--px-outline)" />
      <rect x={4} y={6} width={8} height={6} fill="var(--px-brand)" />
      <rect x={5} y={6} width={2} height={2} fill="var(--px-flame-2)" />
      <rect x={7} y={4} width={2} height={2} fill="var(--px-herb)" />
    </g>
  );
}

function PixelVeg() {
  return (
    <g>
      <rect x={6} y={2} width={4} height={3} fill="var(--px-herb)" />
      <rect x={5} y={5} width={6} height={3} fill="var(--px-outline)" />
      <rect x={6} y={8} width={4} height={4} fill="var(--px-outline)" />
      <rect x={7} y={12} width={2} height={2} fill="var(--px-outline)" />
      <rect x={6} y={5} width={4} height={3} fill="var(--px-flame-1)" />
      <rect x={7} y={8} width={2} height={4} fill="var(--px-flame-2)" />
      <rect x={6} y={5} width={2} height={1} fill="var(--px-flame-3)" />
    </g>
  );
}

function PixelMeat() {
  return (
    <g>
      <rect x={3} y={4} width={10} height={8} fill="var(--px-outline)" />
      <rect x={4} y={5} width={8} height={6} fill="var(--px-brand)" />
      <rect x={5} y={6} width={3} height={2} fill="var(--px-ceramic)" />
      <rect x={9} y={8} width={2} height={2} fill="var(--px-flame-1)" />
      <rect x={4} y={10} width={8} height={1} fill="var(--px-brand-lo)" />
    </g>
  );
}

function PixelChicken() {
  return (
    <g>
      <rect x={3} y={5} width={7} height={6} fill="var(--px-outline)" />
      <rect x={10} y={7} width={4} height={2} fill="var(--px-outline)" />
      <rect x={11} y={7} width={2} height={2} fill="var(--px-ceramic)" />
      <rect x={4} y={6} width={5} height={4} fill="var(--px-wood)" />
      <rect x={5} y={6} width={3} height={2} fill="var(--px-flame-2)" />
    </g>
  );
}

function PixelSeafood() {
  return (
    <g>
      <rect x={4} y={5} width={7} height={6} fill="var(--px-outline)" />
      <rect x={11} y={4} width={2} height={8} fill="var(--px-outline)" />
      <rect x={5} y={6} width={5} height={4} fill="var(--px-water)" />
      <rect x={6} y={7} width={3} height={2} fill="var(--px-water-hi)" />
      <rect x={11} y={6} width={2} height={4} fill="var(--px-water)" />
      <rect x={6} y={7} width={1} height={1} fill="var(--px-outline)" />
    </g>
  );
}

function PixelCheese() {
  return (
    <g>
      <rect x={3} y={6} width={10} height={6} fill="var(--px-outline)" />
      <rect x={6} y={4} width={6} height={2} fill="var(--px-outline)" />
      <rect x={4} y={7} width={8} height={4} fill="var(--px-flame-2)" />
      <rect x={7} y={5} width={4} height={2} fill="var(--px-flame-3)" />
      <rect x={5} y={8} width={2} height={2} fill="var(--px-wood)" />
      <rect x={9} y={9} width={1} height={1} fill="var(--px-wood)" />
    </g>
  );
}

function PixelGrain() {
  return (
    <g>
      <rect x={3} y={8} width={10} height={5} fill="var(--px-outline)" />
      <rect x={4} y={9} width={8} height={3} fill="var(--px-wood)" />
      <rect x={4} y={6} width={8} height={3} fill="var(--px-outline)" />
      <rect x={5} y={6} width={6} height={2} fill="var(--px-dough-hi)" />
      <rect x={6} y={5} width={4} height={1} fill="var(--px-ceramic)" />
    </g>
  );
}

function PixelCoffee() {
  return (
    <g>
      <rect x={4} y={4} width={8} height={8} fill="var(--px-outline)" />
      <rect x={5} y={3} width={6} height={10} fill="var(--px-outline)" />
      <rect x={5} y={5} width={6} height={6} fill="var(--px-coffee)" />
      <rect x={7} y={4} width={2} height={8} fill="var(--px-outline)" />
      <rect x={5} y={6} width={1} height={3} fill="var(--px-coffee-hi)" />
    </g>
  );
}

function PixelCocoa() {
  return (
    <g>
      <rect x={3} y={4} width={10} height={8} fill="var(--px-outline)" />
      <rect x={4} y={5} width={8} height={6} fill="var(--px-coffee)" />
      <rect x={7} y={5} width={2} height={6} fill="var(--px-outline)" />
      <rect x={4} y={7} width={8} height={1} fill="var(--px-outline)" />
      <rect x={5} y={5} width={1} height={1} fill="var(--px-coffee-hi)" />
      <rect x={10} y={5} width={1} height={1} fill="var(--px-coffee-hi)" />
    </g>
  );
}

function PixelFruit() {
  return (
    <g>
      <rect x={6} y={2} width={3} height={2} fill="var(--px-herb)" />
      <rect x={4} y={4} width={8} height={8} fill="var(--px-outline)" />
      <rect x={3} y={6} width={10} height={4} fill="var(--px-outline)" />
      <rect x={5} y={5} width={6} height={6} fill="var(--px-flame-3)" />
      <rect x={4} y={7} width={8} height={3} fill="var(--px-flame-2)" />
      <rect x={5} y={6} width={2} height={2} fill="var(--px-ceramic)" />
    </g>
  );
}

function PixelNut() {
  return (
    <g>
      <rect x={5} y={3} width={6} height={2} fill="var(--px-outline)" />
      <rect x={4} y={5} width={8} height={6} fill="var(--px-outline)" />
      <rect x={6} y={11} width={4} height={2} fill="var(--px-outline)" />
      <rect x={5} y={5} width={6} height={6} fill="var(--px-wood)" />
      <rect x={6} y={5} width={3} height={3} fill="var(--px-wood-hi)" />
      <rect x={7} y={7} width={2} height={3} fill="var(--px-wood-lo)" />
    </g>
  );
}

const INGREDIENT_RENDERERS: Record<IngredientPixelId, () => React.ReactNode> = {
  flour: PixelFlour,
  water: PixelWater,
  milk: PixelMilk,
  butter: PixelButter,
  oil: PixelOil,
  egg: PixelEgg,
  salt: PixelSalt,
  sugar: PixelSugar,
  yeast: PixelYeast,
  spice: PixelSpice,
  herb: PixelHerb,
  onion: PixelOnion,
  garlic: PixelGarlic,
  tomato: PixelTomato,
  veg: PixelVeg,
  meat: PixelMeat,
  chicken: PixelChicken,
  seafood: PixelSeafood,
  cheese: PixelCheese,
  grain: PixelGrain,
  coffee: PixelCoffee,
  cocoa: PixelCocoa,
  fruit: PixelFruit,
  nut: PixelNut,
};

export function IngredientPixelIcon({
  iconId,
  className,
}: {
  iconId: IngredientPixelId;
  className?: string;
}) {
  const renderIcon = INGREDIENT_RENDERERS[iconId] ?? PixelGrain;
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {renderIcon()}
    </svg>
  );
}
