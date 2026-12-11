import type { CookPixelSceneId } from "@/lib/cook/pixel-scene";

/**
 * 22 hand-crafted 40×24 animated pixel-art dioramas for BYTE Cook Mode.
 * Zero external assets or binary GIFs — crisp integer pixel coordinates,
 * light/dark CSS token palette, and retro CSS steps() animations.
 */

function CounterBackdrop({ darkFloor = false, stove = false }: { darkFloor?: boolean; stove?: boolean }) {
  return (
    <g>
      {/* Subtle kitchen wall backsplash tiles */}
      <rect x={0} y={0} width={40} height={19} fill="var(--px-wall)" />
      <g fill="var(--px-wall-tile)" opacity="0.55">
        <rect x={4} y={3} width={6} height={3} />
        <rect x={14} y={3} width={6} height={3} />
        <rect x={24} y={3} width={6} height={3} />
        <rect x={9} y={8} width={6} height={3} />
        <rect x={19} y={8} width={6} height={3} />
        <rect x={29} y={8} width={6} height={3} />
      </g>
      {/* Counter horizon */}
      <rect x={0} y={19} width={40} height={1} fill="var(--px-outline)" />
      <rect x={0} y={20} width={40} height={1} fill={darkFloor ? "var(--px-metal)" : "var(--px-counter-top)"} />
      <rect x={0} y={21} width={40} height={3} fill={darkFloor ? "var(--px-metal-lo)" : "var(--px-counter)"} />
      {stove && (
        <g>
          {/* Retro stovetop grate & burner */}
          <rect x={12} y={18} width={16} height={2} fill="var(--px-outline)" />
          <rect x={13} y={18} width={14} height={1} fill="var(--px-metal-lo)" />
          <rect x={15} y={19} width={10} height={1} fill="var(--px-metal)" />
        </g>
      )}
    </g>
  );
}

function StoveFlames({ y = 16, xOffset = 0 }: { y?: number; xOffset?: number }) {
  return (
    <g transform={`translate(${xOffset}, ${y})`}>
      <g className="px-anim-flame-a" style={{ transformOrigin: "20px 3px" }}>
        <rect x={14} y={1} width={2} height={2} fill="var(--px-flame-1)" />
        <rect x={15} y={0} width={1} height={1} fill="var(--px-flame-2)" />
        <rect x={19} y={0} width={2} height={3} fill="var(--px-flame-1)" />
        <rect x={19} y={1} width={1} height={1} fill="var(--px-flame-3)" />
        <rect x={24} y={1} width={2} height={2} fill="var(--px-flame-1)" />
      </g>
      <g className="px-anim-flame-b" style={{ transformOrigin: "20px 3px" }}>
        <rect x={16} y={1} width={2} height={2} fill="var(--px-flame-2)" />
        <rect x={17} y={0} width={1} height={1} fill="var(--px-flame-3)" />
        <rect x={21} y={1} width={3} height={2} fill="var(--px-flame-2)" />
        <rect x={22} y={0} width={1} height={1} fill="var(--px-flame-3)" />
      </g>
    </g>
  );
}

function SceneChop() {
  return (
    <g>
      <CounterBackdrop />
      {/* Wooden cutting board with handle & shadow */}
      <rect x={7} y={15} width={26} height={5} fill="var(--px-outline)" />
      <rect x={8} y={16} width={24} height={2} fill="var(--px-wood-hi)" />
      <rect x={8} y={18} width={24} height={1} fill="var(--px-wood-lo)" />
      <rect x={30} y={16} width={1} height={2} fill="var(--px-outline)" />
      {/* Carrot & herbs already chopped */}
      <rect x={9} y={14} width={2} height={2} fill="var(--px-flame-2)" />
      <rect x={12} y={14} width={2} height={2} fill="var(--px-flame-1)" />
      <rect x={10} y={13} width={1} height={1} fill="var(--px-herb-hi)" />
      <rect x={15} y={14} width={5} height={2} fill="var(--px-herb)" />
      <rect x={15} y={14} width={4} height={1} fill="var(--px-herb-hi)" />
      {/* Hopping sliced piece */}
      <g className="px-anim-pop">
        <rect x={22} y={14} width={2} height={2} fill="var(--px-flame-2)" />
        <rect x={22} y={14} width={1} height={1} fill="var(--px-flame-3)" />
      </g>
      {/* Chef knife chopping onto board */}
      <g className="px-anim-chop" style={{ transformOrigin: "28px 9px" }}>
        {/* Handle */}
        <rect x={27} y={6} width={6} height={2} fill="var(--px-outline)" />
        <rect x={28} y={6} width={4} height={1} fill="var(--px-wood)" />
        {/* Bolster & steel blade */}
        <rect x={18} y={6} width={9} height={5} fill="var(--px-outline)" />
        <rect x={19} y={7} width={7} height={3} fill="var(--px-metal)" />
        <rect x={19} y={7} width={7} height={1} fill="var(--px-metal-hi)" />
        <rect x={19} y={10} width={6} height={1} fill="var(--px-metal-lo)" />
      </g>
    </g>
  );
}

function SceneWhisk() {
  return (
    <g>
      <CounterBackdrop />
      {/* Large ceramic mixing bowl */}
      <rect x={10} y={11} width={20} height={8} fill="var(--px-outline)" />
      <rect x={11} y={12} width={18} height={6} fill="var(--px-ceramic)" />
      <rect x={11} y={16} width={18} height={2} fill="var(--px-ceramic-lo)" />
      <rect x={12} y={19} width={16} height={1} fill="var(--px-outline)" />
      {/* Golden fluffy batter inside top rim */}
      <rect x={12} y={11} width={16} height={2} fill="var(--px-dough)" />
      <rect x={13} y={11} width={4} height={1} fill="var(--px-dough-hi)" />
      {/* Animated wire whisk + batter droplets */}
      <g className="px-anim-whisk" style={{ transformOrigin: "20px 12px" }}>
        <rect x={19} y={3} width={2} height={5} fill="var(--px-outline)" />
        <rect x={19} y={3} width={1} height={4} fill="var(--px-wood-hi)" />
        <rect x={17} y={8} width={6} height={4} fill="none" />
        <rect x={17} y={8} width={1} height={4} fill="var(--px-metal-lo)" />
        <rect x={19} y={8} width={2} height={4} fill="var(--px-metal-hi)" />
        <rect x={22} y={8} width={1} height={4} fill="var(--px-metal-lo)" />
        <rect x={18} y={11} width={4} height={1} fill="var(--px-metal)" />
      </g>
      <g className="px-anim-bubble-1">
        <rect x={14} y={9} width={1} height={1} fill="var(--px-dough-hi)" />
        <rect x={25} y={8} width={1} height={1} fill="var(--px-dough)" />
      </g>
      <g className="px-anim-bubble-2">
        <rect x={15} y={8} width={1} height={1} fill="var(--px-flame-3)" />
        <rect x={24} y={10} width={1} height={1} fill="var(--px-dough-hi)" />
      </g>
    </g>
  );
}

function SceneStir() {
  return (
    <g>
      <CounterBackdrop />
      {/* Deep ceramic/enameled mixing pot */}
      <rect x={9} y={11} width={22} height={9} fill="var(--px-outline)" />
      <rect x={10} y={12} width={20} height={7} fill="var(--px-brand)" />
      <rect x={11} y={12} width={3} height={6} fill="var(--px-flame-1)" />
      <rect x={10} y={17} width={20} height={2} fill="var(--px-brand-lo)" />
      {/* Sauce pool on top */}
      <rect x={11} y={11} width={18} height={2} fill="var(--px-coffee-hi)" />
      {/* Swirling highlight ripple */}
      <g className="px-anim-ripple">
        <rect x={13} y={11} width={4} height={1} fill="var(--px-dough-hi)" />
        <rect x={22} y={12} width={4} height={1} fill="var(--px-dough)" />
      </g>
      {/* Wooden spoon stirring */}
      <g className="px-anim-stir" style={{ transformOrigin: "21px 12px" }}>
        <rect x={22} y={3} width={2} height={6} fill="var(--px-outline)" />
        <rect x={22} y={4} width={1} height={5} fill="var(--px-wood-hi)" />
        <rect x={20} y={8} width={4} height={4} fill="var(--px-wood)" />
        <rect x={21} y={9} width={2} height={2} fill="var(--px-wood-lo)" />
      </g>
    </g>
  );
}

function SceneKnead() {
  return (
    <g>
      <CounterBackdrop />
      {/* Dusted flour patch on wooden board */}
      <rect x={8} y={18} width={24} height={2} fill="var(--px-ceramic)" />
      <rect x={10} y={19} width={20} height={1} fill="var(--px-ceramic-lo)" />
      {/* Squishing elastic dough dome */}
      <g className="px-anim-knead" style={{ transformOrigin: "20px 18px" }}>
        <rect x={13} y={11} width={14} height={7} fill="var(--px-outline)" />
        <rect x={14} y={10} width={12} height={1} fill="var(--px-outline)" />
        <rect x={14} y={11} width={12} height={6} fill="var(--px-dough)" />
        <rect x={15} y={11} width={6} height={2} fill="var(--px-dough-hi)" />
        <rect x={14} y={15} width={12} height={2} fill="var(--px-dough-lo)" />
        {/* Fold crease */}
        <rect x={17} y={13} width={6} height={1} fill="var(--px-dough-lo)" />
      </g>
      {/* Flour dust puffs */}
      <g className="px-anim-puff-l">
        <rect x={9} y={14} width={2} height={2} fill="var(--px-ceramic)" />
        <rect x={7} y={12} width={1} height={1} fill="var(--px-steam)" />
      </g>
      <g className="px-anim-puff-r">
        <rect x={29} y={14} width={2} height={2} fill="var(--px-ceramic)" />
        <rect x={32} y={12} width={1} height={1} fill="var(--px-steam)" />
      </g>
    </g>
  );
}

function SceneShape() {
  return (
    <g>
      <CounterBackdrop />
      {/* Parchment sheet */}
      <rect x={6} y={16} width={28} height={3} fill="var(--px-outline)" />
      <rect x={7} y={17} width={26} height={1} fill="var(--px-ceramic)" />
      {/* Flattened oval dough sheet */}
      <rect x={11} y={14} width={18} height={3} fill="var(--px-outline)" />
      <rect x={12} y={14} width={16} height={2} fill="var(--px-dough)" />
      <rect x={13} y={14} width={9} height={1} fill="var(--px-dough-hi)" />
      {/* Rolling pin gliding back and forth */}
      <g className="px-anim-roll">
        <rect x={11} y={11} width={2} height={2} fill="var(--px-wood-lo)" />
        <rect x={13} y={10} width={14} height={4} fill="var(--px-outline)" />
        <rect x={14} y={11} width={12} height={2} fill="var(--px-wood-hi)" />
        <rect x={14} y={12} width={12} height={1} fill="var(--px-wood)" />
        <rect x={27} y={11} width={2} height={2} fill="var(--px-wood-lo)" />
      </g>
      <g className="px-anim-sparkle-1">
        <rect x={9} y={11} width={1} height={1} fill="var(--px-ceramic)" />
        <rect x={31} y={13} width={1} height={1} fill="var(--px-ceramic)" />
      </g>
    </g>
  );
}

function SceneFerment() {
  return (
    <g>
      <CounterBackdrop />
      {/* Glass fermentation bowl */}
      <rect x={10} y={10} width={20} height={9} fill="var(--px-outline)" />
      <rect x={11} y={11} width={18} height={7} fill="var(--px-water)" opacity="0.28" />
      <rect x={11} y={11} width={1} height={7} fill="var(--px-water-hi)" />
      <rect x={28} y={11} width={1} height={7} fill="var(--px-water-hi)" />
      {/* Expanding bubbly dough dome */}
      <g className="px-anim-rise" style={{ transformOrigin: "20px 18px" }}>
        <rect x={12} y={12} width={16} height={6} fill="var(--px-dough)" />
        <rect x={14} y={10} width={12} height={2} fill="var(--px-dough-hi)" />
        <rect x={12} y={16} width={16} height={2} fill="var(--px-dough-lo)" />
      </g>
      {/* Rising fermentation bubbles */}
      <g className="px-anim-bubble-1">
        <rect x={15} y={8} width={2} height={2} fill="var(--px-dough-hi)" />
        <rect x={23} y={7} width={1} height={1} fill="var(--px-steam)" />
      </g>
      <g className="px-anim-bubble-2">
        <rect x={19} y={6} width={2} height={2} fill="var(--px-steam)" />
        <rect x={24} y={9} width={2} height={1} fill="var(--px-dough)" />
      </g>
      {/* Tiny pixel clock badge top-right */}
      <rect x={32} y={3} width={5} height={5} fill="var(--px-outline)" />
      <rect x={33} y={4} width={3} height={3} fill="var(--px-ceramic)" />
      <rect x={34} y={4} width={1} height={2} fill="var(--px-brand)" />
      <rect x={35} y={5} width={1} height={1} fill="var(--px-brand)" />
    </g>
  );
}

function ScenePreheat() {
  return (
    <g>
      <CounterBackdrop darkFloor />
      {/* Retro countertop oven */}
      <rect x={8} y={4} width={24} height={15} fill="var(--px-outline)" />
      <rect x={9} y={5} width={22} height={13} fill="var(--px-metal)" />
      {/* Top dial panel */}
      <rect x={10} y={6} width={20} height={3} fill="var(--px-metal-lo)" />
      <rect x={12} y={7} width={2} height={1} fill="var(--px-ceramic)" />
      <rect x={16} y={7} width={2} height={1} fill="var(--px-ceramic)" />
      <g className="px-anim-led">
        <rect x={27} y={7} width={2} height={1} fill="var(--px-flame-1)" />
      </g>
      {/* Glass chamber with red-hot glowing coils */}
      <rect x={11} y={10} width={18} height={7} fill="var(--px-outline)" />
      <g className="px-anim-oven-glow">
        <rect x={12} y={11} width={16} height={5} fill="#462016" />
        {/* Top & bottom heating elements */}
        <rect x={13} y={11} width={14} height={1} fill="var(--px-flame-1)" />
        <rect x={15} y={11} width={10} height={1} fill="var(--px-flame-2)" />
        <rect x={13} y={15} width={14} height={1} fill="var(--px-flame-1)" />
        <rect x={15} y={15} width={10} height={1} fill="var(--px-flame-3)" />
      </g>
      {/* Rising heat gauge on right wall */}
      <g className="px-anim-heat-bar">
        <rect x={34} y={7} width={2} height={9} fill="var(--px-outline)" />
        <rect x={34} y={10} width={2} height={6} fill="var(--px-flame-1)" />
        <rect x={34} y={13} width={2} height={3} fill="var(--px-flame-2)" />
      </g>
    </g>
  );
}

function SceneBake() {
  return (
    <g>
      <CounterBackdrop darkFloor />
      {/* Golden pixel oven cabinet */}
      <rect x={7} y={4} width={26} height={15} fill="var(--px-outline)" />
      <rect x={8} y={5} width={24} height={13} fill="var(--px-metal)" />
      <rect x={9} y={6} width={22} height={2} fill="var(--px-ceramic-lo)" />
      <rect x={11} y={6} width={2} height={1} fill="var(--px-outline)" />
      <rect x={15} y={6} width={2} height={1} fill="var(--px-outline)" />
      <g className="px-anim-led">
        <rect x={28} y={6} width={2} height={1} fill="var(--px-flame-2)" />
      </g>
      {/* Warm illuminated oven window */}
      <rect x={10} y={9} width={20} height={8} fill="var(--px-outline)" />
      <g className="px-anim-oven-glow">
        <rect x={11} y={10} width={18} height={6} fill="#5e3214" />
        <rect x={12} y={10} width={16} height={5} fill="#8b4b1a" opacity="0.7" />
      </g>
      {/* Baking tray */}
      <rect x={12} y={15} width={16} height={1} fill="var(--px-metal-hi)" />
      {/* Golden rising loaf with score marks */}
      <g className="px-anim-rise" style={{ transformOrigin: "20px 15px" }}>
        <rect x={14} y={12} width={12} height={3} fill="var(--px-wood)" />
        <rect x={15} y={11} width={10} height={2} fill="var(--px-flame-2)" />
        <rect x={17} y={11} width={2} height={1} fill="var(--px-dough-hi)" />
        <rect x={21} y={11} width={2} height={1} fill="var(--px-dough-hi)" />
      </g>
      {/* Warm glass reflection */}
      <rect x={12} y={10} width={1} height={5} fill="var(--px-steam)" opacity="0.45" />
    </g>
  );
}

function SceneBoil() {
  return (
    <g>
      <CounterBackdrop darkFloor stove />
      <StoveFlames />
      {/* Rising multi-column pixel steam */}
      <g className="px-anim-steam-1">
        <rect x={15} y={2} width={2} height={2} fill="var(--px-steam)" />
        <rect x={16} y={4} width={2} height={2} fill="var(--px-steam)" opacity="0.75" />
      </g>
      <g className="px-anim-steam-2">
        <rect x={20} y={1} width={2} height={3} fill="var(--px-steam)" />
        <rect x={19} y={5} width={2} height={1} fill="var(--px-steam)" opacity="0.7" />
      </g>
      <g className="px-anim-steam-3">
        <rect x={24} y={2} width={2} height={2} fill="var(--px-steam)" />
        <rect x={23} y={4} width={2} height={2} fill="var(--px-steam)" opacity="0.7" />
      </g>
      {/* Enameled cooking pot with side handles */}
      <rect x={10} y={11} width={3} height={2} fill="var(--px-outline)" />
      <rect x={27} y={11} width={3} height={2} fill="var(--px-outline)" />
      <rect x={12} y={9} width={16} height={8} fill="var(--px-outline)" />
      <rect x={13} y={10} width={14} height={6} fill="var(--px-brand)" />
      <rect x={14} y={10} width={3} height={5} fill="var(--px-flame-1)" />
      <rect x={13} y={15} width={14} height={1} fill="var(--px-brand-lo)" />
      {/* Hinged simmering lid gently venting steam */}
      <g className="px-anim-lid-simmer" style={{ transformOrigin: "13px 9px" }}>
        <rect x={18} y={6} width={4} height={2} fill="var(--px-outline)" />
        <rect x={19} y={6} width={2} height={1} fill="var(--px-flame-2)" />
        <rect x={12} y={8} width={16} height={2} fill="var(--px-outline)" />
        <rect x={13} y={8} width={14} height={1} fill="var(--px-metal-hi)" />
      </g>
      {/* Boiling rim bubbles */}
      <g className="px-anim-bubble-1">
        <rect x={14} y={7} width={1} height={1} fill="var(--px-steam)" />
        <rect x={25} y={7} width={1} height={1} fill="var(--px-steam)" />
      </g>
    </g>
  );
}

function SceneFry() {
  return (
    <g>
      <CounterBackdrop darkFloor stove />
      <StoveFlames xOffset={-2} />
      {/* Heavy iron skillet + long handle */}
      <rect x={26} y={13} width={8} height={2} fill="var(--px-outline)" />
      <rect x={27} y={13} width={6} height={1} fill="var(--px-wood)" />
      <rect x={9} y={13} width={18} height={4} fill="var(--px-outline)" />
      <rect x={10} y={14} width={16} height={2} fill="var(--px-metal-lo)" />
      <rect x={11} y={14} width={14} height={1} fill="var(--px-flame-2)" />
      {/* Sizzling golden food & herbs (staggered physics) */}
      <g className="px-anim-sizzle-a">
        <rect x={12} y={11} width={4} height={3} fill="var(--px-flame-1)" />
        <rect x={13} y={11} width={2} height={1} fill="var(--px-flame-3)" />
        <rect x={21} y={11} width={4} height={3} fill="var(--px-wood-hi)" />
        <rect x={22} y={11} width={2} height={1} fill="var(--px-dough-hi)" />
      </g>
      <g className="px-anim-sizzle-b">
        <rect x={17} y={12} width={3} height={2} fill="var(--px-herb)" />
        <rect x={18} y={11} width={1} height={1} fill="var(--px-herb-hi)" />
      </g>
      {/* Sizzle sparks & aroma wisps */}
      <g className="px-anim-bubble-1">
        <rect x={14} y={8} width={1} height={1} fill="var(--px-flame-3)" />
        <rect x={23} y={7} width={1} height={1} fill="var(--px-flame-2)" />
      </g>
      <g className="px-anim-steam-2">
        <rect x={18} y={5} width={1} height={3} fill="var(--px-steam)" opacity="0.8" />
        <rect x={20} y={6} width={1} height={2} fill="var(--px-steam)" opacity="0.6" />
      </g>
    </g>
  );
}

function SceneGrill() {
  return (
    <g>
      <CounterBackdrop darkFloor />
      {/* Grill body */}
      <rect x={8} y={12} width={24} height={7} fill="var(--px-outline)" />
      <rect x={9} y={13} width={22} height={5} fill="var(--px-metal-lo)" />
      {/* Glowing ember bed */}
      <g className="px-anim-oven-glow">
        <rect x={10} y={15} width={20} height={2} fill="var(--px-brand)" />
        <rect x={12} y={15} width={4} height={1} fill="var(--px-flame-2)" />
        <rect x={18} y={16} width={5} height={1} fill="var(--px-flame-3)" />
        <rect x={25} y={15} width={4} height={1} fill="var(--px-flame-1)" />
      </g>
      {/* Grill grate bars */}
      <rect x={9} y={12} width={22} height={1} fill="var(--px-metal-hi)" />
      {/* Seared cutlet / veggies with char stripes */}
      <rect x={12} y={9} width={9} height={3} fill="var(--px-outline)" />
      <rect x={13} y={10} width={7} height={2} fill="var(--px-wood)" />
      <rect x={14} y={10} width={1} height={2} fill="var(--px-outline)" />
      <rect x={17} y={10} width={1} height={2} fill="var(--px-outline)" />
      <rect x={23} y={10} width={5} height={2} fill="var(--px-herb)" />
      <rect x={24} y={10} width={1} height={2} fill="var(--px-outline)" />
      {/* Drifting smoke columns */}
      <g className="px-anim-steam-1">
        <rect x={14} y={4} width={2} height={3} fill="var(--px-steam)" opacity="0.8" />
      </g>
      <g className="px-anim-steam-2">
        <rect x={19} y={2} width={2} height={4} fill="var(--px-steam)" opacity="0.7" />
      </g>
      <g className="px-anim-steam-3">
        <rect x={25} y={4} width={2} height={3} fill="var(--px-steam)" opacity="0.75" />
      </g>
    </g>
  );
}

function SceneSteam() {
  return (
    <g>
      <CounterBackdrop darkFloor stove />
      <StoveFlames />
      {/* Base water pot */}
      <rect x={12} y={13} width={16} height={5} fill="var(--px-outline)" />
      <rect x={13} y={14} width={14} height={3} fill="var(--px-metal)" />
      <rect x={13} y={14} width={3} height={3} fill="var(--px-metal-hi)" />
      {/* Stacked bamboo/steel steamer basket */}
      <rect x={11} y={9} width={18} height={5} fill="var(--px-outline)" />
      <rect x={12} y={10} width={16} height={3} fill="var(--px-wood-hi)" />
      <rect x={12} y={12} width={16} height={1} fill="var(--px-wood)" />
      {/* Steaming dome lid slightly ajar */}
      <g className="px-anim-rattle">
        <rect x={18} y={6} width={4} height={1} fill="var(--px-outline)" />
        <rect x={12} y={7} width={16} height={3} fill="var(--px-outline)" />
        <rect x={13} y={8} width={14} height={1} fill="var(--px-wood)" />
      </g>
      {/* Plumes of white pixel steam */}
      <g className="px-anim-steam-1">
        <rect x={13} y={2} width={3} height={3} fill="var(--px-steam)" />
        <rect x={15} y={4} width={2} height={2} fill="var(--px-steam)" />
      </g>
      <g className="px-anim-steam-2">
        <rect x={19} y={1} width={3} height={3} fill="var(--px-steam)" />
      </g>
      <g className="px-anim-steam-3">
        <rect x={24} y={2} width={3} height={3} fill="var(--px-steam)" />
      </g>
    </g>
  );
}

function SceneSeason() {
  return (
    <g>
      <CounterBackdrop />
      {/* Plated food below receiving seasoning */}
      <rect x={8} y={16} width={24} height={3} fill="var(--px-outline)" />
      <rect x={9} y={17} width={22} height={1} fill="var(--px-ceramic)" />
      <rect x={13} y={14} width={14} height={3} fill="var(--px-wood)" />
      <rect x={14} y={14} width={12} height={1} fill="var(--px-flame-2)" />
      <rect x={18} y={13} width={4} height={1} fill="var(--px-herb-hi)" />
      {/* Tilted pixel spice shaker */}
      <g className="px-anim-shake-soft" style={{ transformOrigin: "20px 6px" }}>
        <rect x={16} y={2} width={8} height={6} fill="var(--px-outline)" />
        <rect x={17} y={3} width={6} height={3} fill="var(--px-metal-hi)" />
        <rect x={17} y={6} width={6} height={2} fill="var(--px-metal-lo)" />
        <rect x={18} y={4} width={2} height={1} fill="var(--px-brand)" />
      </g>
      {/* Falling salt & spice grains */}
      <g className="px-anim-drop-1">
        <rect x={16} y={9} width={1} height={1} fill="var(--px-ceramic)" />
        <rect x={21} y={11} width={1} height={1} fill="var(--px-flame-1)" />
      </g>
      <g className="px-anim-drop-2">
        <rect x={19} y={10} width={1} height={1} fill="var(--px-ceramic)" />
        <rect x={23} y={9} width={1} height={1} fill="var(--px-herb-hi)" />
      </g>
      <g className="px-anim-drop-3">
        <rect x={17} y={12} width={1} height={1} fill="var(--px-flame-2)" />
        <rect x={22} y={12} width={1} height={1} fill="var(--px-ceramic)" />
      </g>
    </g>
  );
}

function SceneMeasure() {
  return (
    <g>
      <CounterBackdrop />
      {/* Digital precision scale */}
      <rect x={11} y={14} width={18} height={5} fill="var(--px-outline)" />
      <rect x={12} y={15} width={16} height={3} fill="var(--px-metal)" />
      {/* LED screen */}
      <rect x={14} y={16} width={12} height={2} fill="var(--px-outline)" />
      <g className="px-anim-led">
        <rect x={16} y={16} width={2} height={1} fill="var(--px-herb-hi)" />
        <rect x={19} y={16} width={2} height={1} fill="var(--px-herb-hi)" />
        <rect x={22} y={16} width={2} height={1} fill="var(--px-herb-hi)" />
      </g>
      {/* Scale platter & weighing bowl */}
      <rect x={13} y={12} width={14} height={2} fill="var(--px-outline)" />
      <rect x={14} y={12} width={12} height={1} fill="var(--px-metal-hi)" />
      <rect x={12} y={8} width={16} height={4} fill="var(--px-outline)" />
      <rect x={13} y={9} width={14} height={2} fill="var(--px-ceramic)" />
      <rect x={14} y={8} width={12} height={1} fill="var(--px-dough)" />
      {/* Falling measured ingredient granules */}
      <g className="px-anim-drop-1">
        <rect x={18} y={3} width={2} height={2} fill="var(--px-dough-hi)" />
      </g>
      <g className="px-anim-drop-2">
        <rect x={21} y={5} width={2} height={2} fill="var(--px-flame-2)" />
      </g>
    </g>
  );
}

function SceneBloom() {
  return (
    <g>
      <CounterBackdrop />
      {/* Glass server */}
      <rect x={15} y={12} width={12} height={7} fill="var(--px-outline)" />
      <rect x={16} y={13} width={10} height={5} fill="var(--px-water)" opacity="0.3" />
      <rect x={16} y={16} width={10} height={2} fill="var(--px-coffee)" />
      {/* V60 dripper cone */}
      <rect x={14} y={7} width={14} height={5} fill="var(--px-outline)" />
      <rect x={15} y={8} width={12} height={2} fill="var(--px-ceramic)" />
      <rect x={17} y={10} width={8} height={2} fill="var(--px-ceramic-lo)" />
      {/* Swelling coffee grounds dome + crema bubbles */}
      <g className="px-anim-bloom" style={{ transformOrigin: "21px 9px" }}>
        <rect x={17} y={6} width={8} height={2} fill="var(--px-coffee-hi)" />
        <rect x={19} y={5} width={4} height={1} fill="var(--px-wood-hi)" />
      </g>
      {/* Gooseneck kettle pouring on the left */}
      <rect x={5} y={4} width={7} height={6} fill="var(--px-outline)" />
      <rect x={6} y={5} width={5} height={4} fill="var(--px-metal-lo)" />
      <rect x={12} y={5} width={4} height={1} fill="var(--px-metal-hi)" />
      <g className="px-anim-pour-flow">
        <rect x={16} y={5} width={1} height={3} fill="var(--px-water-hi)" />
        <rect x={17} y={6} width={1} height={2} fill="var(--px-water)" />
      </g>
      <g className="px-anim-steam-1">
        <rect x={22} y={2} width={1} height={2} fill="var(--px-steam)" />
        <rect x={25} y={3} width={1} height={2} fill="var(--px-steam)" opacity="0.7" />
      </g>
    </g>
  );
}

function ScenePour() {
  return (
    <g>
      <CounterBackdrop />
      {/* Glass carafe filling with coffee */}
      <rect x={16} y={11} width={13} height={8} fill="var(--px-outline)" />
      <rect x={17} y={12} width={11} height={6} fill="var(--px-water)" opacity="0.24" />
      <rect x={17} y={15} width={11} height={3} fill="var(--px-coffee)" />
      <g className="px-anim-ripple">
        <rect x={18} y={14} width={9} height={1} fill="var(--px-coffee-hi)" />
      </g>
      {/* Dripper sitting atop server */}
      <rect x={16} y={8} width={13} height={3} fill="var(--px-outline)" />
      <rect x={17} y={8} width={11} height={2} fill="var(--px-metal-hi)" />
      {/* Kettle spout & flowing water arc */}
      <rect x={6} y={3} width={8} height={6} fill="var(--px-outline)" />
      <rect x={7} y={4} width={6} height={4} fill="var(--px-metal)" />
      <rect x={14} y={4} width={6} height={1} fill="var(--px-metal-hi)" />
      <g className="px-anim-pour-flow">
        <rect x={20} y={4} width={2} height={4} fill="var(--px-water-hi)" />
        <rect x={21} y={11} width={1} height={4} fill="var(--px-water)" />
      </g>
      <g className="px-anim-steam-2">
        <rect x={25} y={3} width={2} height={3} fill="var(--px-steam)" />
      </g>
    </g>
  );
}

function SceneSteep() {
  return (
    <g>
      <CounterBackdrop />
      {/* Glass French press / teapot */}
      <rect x={13} y={7} width={14} height={12} fill="var(--px-outline)" />
      <rect x={11} y={9} width={2} height={6} fill="var(--px-outline)" />
      <rect x={27} y={8} width={2} height={2} fill="var(--px-outline)" />
      {/* Amber infusion liquid */}
      <rect x={14} y={10} width={12} height={8} fill="var(--px-coffee)" />
      <rect x={15} y={10} width={10} height={2} fill="var(--px-flame-2)" opacity="0.65" />
      <rect x={15} y={11} width={1} height={6} fill="var(--px-steam)" opacity="0.35" />
      {/* Plunger rod + mesh filter */}
      <rect x={19} y={3} width={2} height={10} fill="var(--px-metal-hi)" />
      <rect x={17} y={2} width={6} height={2} fill="var(--px-outline)" />
      <rect x={14} y={12} width={12} height={1} fill="var(--px-metal-lo)" />
      {/* Infusing flavor motes & gentle steam */}
      <g className="px-anim-ripple">
        <rect x={17} y={14} width={2} height={1} fill="var(--px-flame-3)" />
        <rect x={21} y={16} width={2} height={1} fill="var(--px-wood-hi)" />
      </g>
      <g className="px-anim-steam-1">
        <rect x={28} y={4} width={2} height={3} fill="var(--px-steam)" />
      </g>
    </g>
  );
}

function SceneShake() {
  return (
    <g>
      <CounterBackdrop />
      {/* Tilted stainless cocktail shaker */}
      <g className="px-anim-shake" style={{ transformOrigin: "20px 12px" }}>
        <rect x={15} y={5} width={10} height={12} fill="var(--px-outline)" />
        <rect x={17} y={3} width={6} height={2} fill="var(--px-outline)" />
        <rect x={18} y={4} width={4} height={1} fill="var(--px-metal-hi)" />
        <rect x={16} y={6} width={8} height={10} fill="var(--px-metal)" />
        <rect x={17} y={6} width={2} height={9} fill="var(--px-metal-hi)" />
        <rect x={22} y={7} width={2} height={8} fill="var(--px-metal-lo)" />
        <rect x={16} y={9} width={8} height={1} fill="var(--px-outline)" />
      </g>
      {/* Motion lines & frost sparkles */}
      <g className="px-anim-sparkle-1">
        <rect x={10} y={7} width={3} height={1} fill="var(--px-water-hi)" />
        <rect x={27} y={12} width={3} height={1} fill="var(--px-water-hi)" />
      </g>
      <g className="px-anim-sparkle-2">
        <rect x={11} y={13} width={2} height={2} fill="var(--px-steam)" />
        <rect x={28} y={6} width={2} height={2} fill="var(--px-water)" />
      </g>
    </g>
  );
}

function SceneBlend() {
  return (
    <g>
      <CounterBackdrop />
      {/* Motor base */}
      <rect x={13} y={14} width={14} height={5} fill="var(--px-outline)" />
      <rect x={14} y={15} width={12} height={3} fill="var(--px-brand)" />
      <rect x={17} y={16} width={6} height={1} fill="var(--px-ceramic)" />
      {/* Subtly humming blender pitcher */}
      <g className="px-anim-blender-hum">
        <rect x={14} y={4} width={12} height={10} fill="var(--px-outline)" />
        <rect x={15} y={5} width={10} height={8} fill="var(--px-water)" opacity="0.3" />
        {/* Lid */}
        <rect x={13} y={3} width={14} height={2} fill="var(--px-outline)" />
        {/* Swirling colorful smoothie vortex */}
        <g className="px-anim-vortex">
          <rect x={15} y={7} width={10} height={6} fill="var(--px-flame-2)" />
          <rect x={16} y={8} width={6} height={2} fill="var(--px-brand)" />
          <rect x={18} y={10} width={5} height={2} fill="var(--px-herb-hi)" />
        </g>
        {/* Spinning pixel blade */}
        <rect x={16} y={12} width={8} height={1} fill="var(--px-metal-hi)" />
      </g>
    </g>
  );
}

function SceneStrain() {
  return (
    <g>
      <CounterBackdrop />
      {/* Receiving glass bowl below */}
      <rect x={13} y={13} width={14} height={6} fill="var(--px-outline)" />
      <rect x={14} y={14} width={12} height={4} fill="var(--px-ceramic)" />
      <rect x={14} y={15} width={12} height={2} fill="var(--px-flame-2)" opacity="0.8" />
      {/* Fine-mesh strainer held above */}
      <rect x={10} y={6} width={22} height={2} fill="var(--px-outline)" />
      <rect x={23} y={6} width={9} height={1} fill="var(--px-metal-hi)" />
      <rect x={13} y={7} width={10} height={3} fill="var(--px-metal-lo)" />
      <rect x={14} y={7} width={8} height={2} fill="var(--px-metal)" />
      {/* Cascading filtered droplets */}
      <g className="px-anim-drop-1">
        <rect x={15} y={10} width={1} height={2} fill="var(--px-flame-3)" />
      </g>
      <g className="px-anim-drop-2">
        <rect x={18} y={11} width={1} height={2} fill="var(--px-flame-2)" />
      </g>
      <g className="px-anim-drop-3">
        <rect x={21} y={10} width={1} height={2} fill="var(--px-water-hi)" />
      </g>
    </g>
  );
}

function SceneChill() {
  return (
    <g>
      <CounterBackdrop />
      {/* Frosted glass tumbler */}
      <rect x={13} y={7} width={14} height={12} fill="var(--px-outline)" />
      <rect x={14} y={8} width={12} height={10} fill="var(--px-water)" opacity="0.45" />
      <rect x={15} y={9} width={1} height={8} fill="var(--px-steam)" opacity="0.6" />
      {/* Bobbing pixel ice cubes */}
      <g className="px-anim-chill-bob-a">
        <rect x={15} y={9} width={4} height={4} fill="var(--px-steam)" />
        <rect x={16} y={10} width={2} height={2} fill="var(--px-water-hi)" />
      </g>
      <g className="px-anim-chill-bob-b">
        <rect x={20} y={11} width={4} height={4} fill="var(--px-steam)" />
        <rect x={21} y={12} width={2} height={2} fill="var(--px-water-hi)" />
      </g>
      {/* Cool breeze frost stars */}
      <g className="px-anim-sparkle-1">
        <rect x={8} y={6} width={1} height={3} fill="var(--px-water-hi)" />
        <rect x={7} y={7} width={3} height={1} fill="var(--px-water-hi)" />
      </g>
      <g className="px-anim-sparkle-2">
        <rect x={31} y={8} width={1} height={3} fill="var(--px-steam)" />
        <rect x={30} y={9} width={3} height={1} fill="var(--px-steam)" />
      </g>
    </g>
  );
}

function SceneServe() {
  return (
    <g>
      <CounterBackdrop />
      {/* Hero ceramic dinner plate */}
      <rect x={8} y={15} width={24} height={4} fill="var(--px-outline)" />
      <rect x={9} y={16} width={22} height={2} fill="var(--px-ceramic)" />
      <rect x={11} y={17} width={18} height={1} fill="var(--px-ceramic-lo)" />
      {/* Plated finished dish with warm glaze & fresh herb leaf */}
      <rect x={13} y={11} width={14} height={5} fill="var(--px-outline)" />
      <rect x={14} y={12} width={12} height={3} fill="var(--px-flame-2)" />
      <rect x={15} y={12} width={7} height={1} fill="var(--px-flame-3)" />
      <rect x={18} y={10} width={4} height={2} fill="var(--px-herb)" />
      <rect x={19} y={10} width={2} height={1} fill="var(--px-herb-hi)" />
      {/* Rising aroma steam curls */}
      <g className="px-anim-steam-1">
        <rect x={16} y={5} width={1} height={3} fill="var(--px-steam)" />
      </g>
      <g className="px-anim-steam-2">
        <rect x={23} y={5} width={1} height={3} fill="var(--px-steam)" />
      </g>
      {/* Celebratory 4-point pixel sparkles */}
      <g className="px-anim-sparkle-1">
        <rect x={9} y={6} width={1} height={3} fill="var(--px-flame-2)" />
        <rect x={8} y={7} width={3} height={1} fill="var(--px-flame-2)" />
      </g>
      <g className="px-anim-sparkle-2">
        <rect x={30} y={5} width={1} height={3} fill="var(--px-flame-3)" />
        <rect x={29} y={6} width={3} height={1} fill="var(--px-flame-3)" />
      </g>
    </g>
  );
}

const SCENE_RENDERERS: Record<CookPixelSceneId, () => React.ReactNode> = {
  chop: SceneChop,
  whisk: SceneWhisk,
  stir: SceneStir,
  knead: SceneKnead,
  shape: SceneShape,
  ferment: SceneFerment,
  preheat: ScenePreheat,
  bake: SceneBake,
  boil: SceneBoil,
  fry: SceneFry,
  grill: SceneGrill,
  steam: SceneSteam,
  season: SceneSeason,
  measure: SceneMeasure,
  bloom: SceneBloom,
  pour: ScenePour,
  steep: SceneSteep,
  shake: SceneShake,
  blend: SceneBlend,
  strain: SceneStrain,
  chill: SceneChill,
  serve: SceneServe,
};

export function CookPixelSprite({
  sceneId,
  className,
}: {
  sceneId: CookPixelSceneId;
  className?: string;
}) {
  const renderScene = SCENE_RENDERERS[sceneId] ?? SceneServe;
  return (
    <svg
      viewBox="0 0 40 24"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {renderScene()}
    </svg>
  );
}
