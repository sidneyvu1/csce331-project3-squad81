import React, { useId } from 'react';

function getDrinkPalette(name) {
  const normalizedName = name.toLowerCase();

  if (normalizedName === 'water' || normalizedName.endsWith(' water')) return { color: '#cfe8f5' };
  if (normalizedName.includes('earl grey') && !normalizedName.includes('berry')) return { color: '#b98a5e' };
  if (normalizedName.includes('strawberry') && normalizedName.includes('matcha')) {
    return { top: '#789b59', bottom: '#df7374' };
  }
  if (normalizedName.includes('strawberry')) return { color: '#df7374' };
  if (normalizedName.includes('mango')) return { color: '#e8a43c' };
  if (normalizedName.includes('peach')) return { color: '#e99582' };
  if (normalizedName.includes('lychee')) return { color: '#d9a8c9' };
  if (normalizedName.includes('watermelon')) return { color: '#72a96c' };
  if (normalizedName.includes('blueberry')) return { color: '#7786c0' };
  if (normalizedName.includes('berry')) return { color: '#a8506f' };
  if (normalizedName.includes('grapefruit')) return { color: '#e87943' };
  if (normalizedName.includes('grape') || normalizedName.includes('taro')) return { color: '#9875b5' };
  if (normalizedName.includes('passion') || normalizedName.includes('lemon')) return { color: '#d8b63e' };
  if (normalizedName.includes('matcha') || normalizedName.includes('green tea')) return { color: '#789b59' };
  if (normalizedName.includes('thai')) return { color: '#e58a32' };
  if (normalizedName.includes('brown sugar') || normalizedName.includes('coffee')) return { color: '#ad7047' };
  if (normalizedName.includes('chocolate')) return { color: '#7c5044' };
  if (normalizedName.includes('honeydew')) return { color: '#8cae62' };
  if (normalizedName.includes('milk tea') || normalizedName.includes('oolong') || normalizedName.includes('black tea')) {
    return { color: '#c69664' };
  }
  return { color: '#c97855' };
}

function ToppingIllustration({ topping, x, y }) {
  const name = topping.name.toLowerCase();

  if (name.includes('cheese foam')) {
    return <ellipse cx={x} cy={y} rx="20" ry="9" fill="#fff3d6" stroke="#e2c58f" strokeWidth="2" />;
  }
  if (name.includes('coffee jelly')) {
    return (
      <rect x={x - 16} y={y - 11} width="32" height="22" rx="4" fill="#51352d" />
    );
  }
  if (name.includes('crystal boba')) {
    return <circle cx={x} cy={y} r="14" fill="#f3e8c6" fillOpacity=".92" />;
  }
  if (name.includes('halo halo')) {
    return (
      <g>
        <circle cx={x - 9} cy={y} r="8" fill="#df7374" />
        <rect x={x - 4} y={y - 11} width="15" height="15" rx="3" fill="#e8a43c" />
        <circle cx={x + 9} cy={y + 7} r="8" fill="#9875b5" />
      </g>
    );
  }
  if (name.includes('honey jelly')) {
    return <rect x={x - 16} y={y - 11} width="32" height="22" rx="4" fill="#e2aa43" />;
  }
  if (name.includes('lychee jelly')) {
    return <rect x={x - 16} y={y - 11} width="32" height="22" rx="4" fill="#e9a5ae" />;
  }
  if (name.includes('oreo')) {
    return (
      <g fill="#302723">
        <circle cx={x - 8} cy={y + 4} r="8" />
        <circle cx={x + 4} cy={y - 5} r="9" />
        <circle cx={x + 11} cy={y + 8} r="5" />
      </g>
    );
  }
  if (name.includes('pudding')) {
    return (
      <g>
        <path d={`M${x - 16} ${y + 9}v-7c0-17 32-17 32 0v7Z`} fill="#f0c55e" />
        <path d={`M${x - 13} ${y - 2}q13-12 26 0`} fill="none" stroke="#b87738" strokeWidth="4" strokeLinecap="round" />
      </g>
    );
  }
  if (name.includes('tapioca')) {
    return <circle cx={x} cy={y} r="14" fill="#392923" />;
  }

  return <circle cx={x} cy={y} r="13" fill="#573d33" />;
}

// A bubble waffle on its own (no cup), for waffle items on the food menu.
function WaffleIllustration({ className }) {
  return (
    <svg className={className} viewBox="40 96 300 280" aria-hidden="true" focusable="false">
      <ellipse cx="190" cy="352" rx="128" ry="17" fill="#d9cdb8" opacity=".58" />
      <rect x="62" y="128" width="256" height="204" rx="64" fill="#e9a94a" stroke="#573d33" strokeWidth="7" />
      <circle cx="110" cy="180" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="103" cy="173" r="6" fill="#fde9b4" />
      <circle cx="163" cy="180" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="156" cy="173" r="6" fill="#fde9b4" />
      <circle cx="216" cy="180" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="209" cy="173" r="6" fill="#fde9b4" />
      <circle cx="269" cy="180" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="262" cy="173" r="6" fill="#fde9b4" />
      <circle cx="110" cy="230" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="103" cy="223" r="6" fill="#fde9b4" />
      <circle cx="163" cy="230" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="156" cy="223" r="6" fill="#fde9b4" />
      <circle cx="216" cy="230" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="209" cy="223" r="6" fill="#fde9b4" />
      <circle cx="269" cy="230" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="262" cy="223" r="6" fill="#fde9b4" />
      <circle cx="110" cy="280" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="103" cy="273" r="6" fill="#fde9b4" />
      <circle cx="163" cy="280" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="156" cy="273" r="6" fill="#fde9b4" />
      <circle cx="216" cy="280" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="209" cy="273" r="6" fill="#fde9b4" />
      <circle cx="269" cy="280" r="22" fill="#f7cf74" stroke="#b9782a" strokeWidth="4" />
      <circle cx="262" cy="273" r="6" fill="#fde9b4" />
    </svg>
  );
}

const FOOD_VIEWBOX = '40 96 300 280';

// Mochi: three soft rice cakes on a plate.
function MochiIllustration({ className }) {
  return (
    <svg className={className} viewBox={FOOD_VIEWBOX} aria-hidden="true" focusable="false">
      <ellipse cx="190" cy="318" rx="134" ry="28" fill="#fffaf0" stroke="#573d33" strokeWidth="6" />
      <circle cx="128" cy="270" r="48" fill="#f6b8c4" stroke="#573d33" strokeWidth="6" />
      <circle cx="252" cy="270" r="48" fill="#bcd98e" stroke="#573d33" strokeWidth="6" />
      <circle cx="190" cy="232" r="50" fill="#fff4ea" stroke="#573d33" strokeWidth="6" />
      <ellipse cx="112" cy="252" rx="13" ry="8" fill="#fde4ea" />
      <ellipse cx="236" cy="252" rx="13" ry="8" fill="#e3f0cf" />
      <ellipse cx="172" cy="212" rx="14" ry="8" fill="#ffffff" />
    </svg>
  );
}

// Chicken poppers: golden bites in a striped paper boat.
function ChickenPoppersIllustration({ className }) {
  const bites = [[112, 232, -12], [168, 212, 8], [226, 226, -6], [278, 238, 14], [146, 252, 4], [204, 250, -10], [258, 256, 6]];
  return (
    <svg className={className} viewBox={FOOD_VIEWBOX} aria-hidden="true" focusable="false">
      <ellipse cx="190" cy="350" rx="128" ry="16" fill="#d9cdb8" opacity=".58" />
      {bites.map(([x, y, angle]) => (
        <g key={`${x}-${y}`} transform={`rotate(${angle} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx="34" ry="25" fill="#d9913c" stroke="#8a5216" strokeWidth="4" />
          <circle cx={x - 10} cy={y - 6} r="3" fill="#f4c27a" />
          <circle cx={x + 9} cy={y + 4} r="3" fill="#f4c27a" />
        </g>
      ))}
      <path d="M66 262h248l-28 76a14 14 0 0 1-13 9H107a14 14 0 0 1-13-9L66 262Z" fill="#fffaf0" stroke="#573d33" strokeWidth="6" strokeLinejoin="round" />
      <path d="M112 278l14 52M164 278l6 52M216 278l-6 52M268 278l-14 52" fill="none" stroke="#c94b3c" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

// Spring rolls: two crisp rolls with a dipping sauce.
function SpringRollsIllustration({ className }) {
  return (
    <svg className={className} viewBox={FOOD_VIEWBOX} aria-hidden="true" focusable="false">
      <ellipse cx="190" cy="318" rx="134" ry="28" fill="#fffaf0" stroke="#573d33" strokeWidth="6" />
      <g transform="rotate(-16 180 238)">
        <rect x="72" y="212" width="216" height="52" rx="26" fill="#e4a54c" stroke="#573d33" strokeWidth="6" />
        <path d="M120 214l-18 48M168 214l-18 48M216 214l-18 48M262 216l-16 44" fill="none" stroke="#b9772a" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g transform="rotate(-8 196 282)">
        <rect x="86" y="258" width="216" height="50" rx="25" fill="#eab35c" stroke="#573d33" strokeWidth="6" />
        <path d="M134 260l-18 46M182 260l-18 46M230 260l-18 46" fill="none" stroke="#b9772a" strokeWidth="5" strokeLinecap="round" />
      </g>
      <ellipse cx="292" cy="196" rx="30" ry="14" fill="#c94b3c" stroke="#573d33" strokeWidth="5" />
    </svg>
  );
}

// Sweet potato fries: orange fries in a red carton.
function FriesIllustration({ className }) {
  const fries = [[112, 150, -10], [136, 136, -4], [160, 128, 2], [184, 122, -2], [208, 128, 4], [232, 136, 8], [256, 150, 12], [148, 158, 6], [220, 156, -6]];
  return (
    <svg className={className} viewBox={FOOD_VIEWBOX} aria-hidden="true" focusable="false">
      <ellipse cx="190" cy="352" rx="120" ry="16" fill="#d9cdb8" opacity=".58" />
      {fries.map(([x, y, angle]) => (
        <rect key={`${x}-${y}`} x={x - 10} y={y} width="20" height="120" rx="5" fill="#f0a04b" stroke="#a8601e" strokeWidth="4" transform={`rotate(${angle} ${x} ${y + 60})`} />
      ))}
      <path d="M96 222h188l-20 118a12 12 0 0 1-12 10H128a12 12 0 0 1-12-10L96 222Z" fill="#c94b3c" stroke="#573d33" strokeWidth="6" strokeLinejoin="round" />
      <path d="M150 262c12 14 28 14 40 0s28-14 40 0" fill="none" stroke="#fffaf0" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

// Food items get their own picture instead of a cup.
const FOOD_DRAWINGS = [
  [/waffle/i, WaffleIllustration],
  [/mochi/i, MochiIllustration],
  [/popper|nugget|popcorn chicken/i, ChickenPoppersIllustration],
  [/spring roll|egg roll/i, SpringRollsIllustration],
  [/fries/i, FriesIllustration]
];

export default function DrinkIllustration({
  name,
  className,
  iceLevel,
  toppings = []
}) {
  const gradientId = `drink-gradient-${useId().replace(/:/g, '')}`;
  const FoodDrawing = FOOD_DRAWINGS.find(([pattern]) => pattern.test(name))?.[1];
  if (FoodDrawing) return <FoodDrawing className={className} />;
  // Drinks topped with cheese foam (or a "cloud") show a cream layer at the top.
  const foamCap = /cheese foam|cloud/i.test(name);
  const palette = getDrinkPalette(name);
  const liquidFill = palette.top
    ? `url(#${gradientId})`
    : palette.color;
  const iceCount = iceLevel === 'Regular' ? 3 : iceLevel === 'Less' ? 1 : 0;
  const visibleToppings = toppings.slice(0, 8);
  const toppingRows = visibleToppings.map((topping, index) => {
    const y = visibleToppings.length === 1
      ? 300
      : 204 + (index * 111) / (visibleToppings.length - 1);
    const left = 100 + ((y - 178) * 13) / 139 + 18;
    const right = 268 - ((y - 178) * 12) / 139 - 18;

    return {
      topping,
      positions: [0, 1, 2, 3].map((position) => ({
        x: left + ((right - left) * position) / 3,
        y
      }))
    };
  });

  return (
    <svg
      className={className}
      viewBox="0 0 360 400"
      aria-hidden="true"
      focusable="false"
    >
      {palette.top && (
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.top} />
            <stop offset="40%" stopColor={palette.top} />
            <stop offset="60%" stopColor={palette.bottom} />
            <stop offset="100%" stopColor={palette.bottom} />
          </linearGradient>
        </defs>
      )}
      <ellipse cx="184" cy="359" rx="122" ry="17" fill="#d9cdb8" opacity=".58" />
      <path d="M92 123h184l-17 193a23 23 0 0 1-23 21h-104a23 23 0 0 1-23-21L92 123Z" fill="#fffaf0" stroke="#573d33" strokeWidth="7" strokeLinejoin="round" />
      <path d="M100 178h168l-12 139a20 20 0 0 1-20 16h-102a21 21 0 0 1-21-16l-13-139Z" fill={liquidFill} />
      {foamCap && <path d="M100 178h168l-3.4 40H103.4L100 178Z" fill="#f8e2a8" />}
      {iceCount > 0 && (
        <>
          <rect x="114" y="188" width="36" height="30" rx="4" fill="#fffaf0" />
          {iceCount === 3 && (
            <>
              <rect x="159" y="197" width="36" height="30" rx="4" fill="#fffaf0" />
              <rect x="211" y="185" width="36" height="30" rx="4" fill="#fffaf0" />
            </>
          )}
        </>
      )}
      {iceLevel === 'Hot' ? (
        <g fill="none" stroke="#c97855" strokeWidth="9" strokeLinecap="round">
          <path d="M128 100c-16-16 16-30 0-48" />
          <path d="M184 92c-16-16 16-30 0-48" />
          <path d="M240 100c-16-16 16-30 0-48" />
        </g>
      ) : (
        <path d="M154 35l32 192" fill="none" stroke="#573d33" strokeWidth="12" strokeLinecap="round" />
      )}
      <path d="M80 119h207" fill="none" stroke="#573d33" strokeWidth="9" strokeLinecap="round" />
      {toppingRows.map(({ topping, positions }) => (
        <g key={topping.inventory_id || topping.name}>
          {positions.map((position, index) => (
            <ToppingIllustration
              key={index}
              topping={topping}
              x={position.x}
              y={position.y}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}
