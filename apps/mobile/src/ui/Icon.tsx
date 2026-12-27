import Svg, { Circle, Path, Rect } from 'react-native-svg';

// App-drawn icons, identical on every phone (system emoji differ between
// phones). Faces have no skin tone and no gender.

export type IconName =
  | 'yes' | 'no' | 'lost' | 'speaker' | 'swap' | 'pause' | 'play' | 'undo' | 'clear' | 'send'
  | 'home' | 'ask' | 'scan' | 'cards' | 'say' | 'tutor' | 'learner' | 'words' | 'offline' | 'expand' | 'collapse' | 'noPicture' | 'back'
  | 'mic' | 'stop' | 'snap' | 'guess' | 'point';

interface Props {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export function Icon({ name, size = 28, color = '#1D2125', strokeWidth = 2.2 }: Props) {
  const s = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {shape(name, s, color)}
    </Svg>
  );
}

function shape(name: IconName, s: Record<string, unknown>, color: string) {
  switch (name) {
    case 'yes':
      return <Path d="M4.5 12.5l5 5L19.5 7" {...s} strokeWidth={3.2} />;
    case 'no':
      return <Path d="M6 6l12 12M18 6L6 18" {...s} strokeWidth={3.2} />;
    case 'lost':
      // A puzzled face with a question mark floating above it.
      return (
        <>
          <Circle cx="10" cy="14" r="7.2" {...s} />
          <Circle cx="7.6" cy="12.6" r="1.1" fill={color} />
          <Circle cx="12.4" cy="12.6" r="1.1" fill={color} />
          <Path d="M7.2 17.4c1-0.8 1.9-0.8 2.8 0s1.9 0.8 2.8 0" {...s} strokeWidth={1.8} />
          <Path d="M16.4 3.6a2.3 2.3 0 1 1 3 2.2c-.7.3-1 .8-1 1.4v.5" {...s} strokeWidth={2} />
          <Circle cx="18.4" cy="10.4" r="1.05" fill={color} />
        </>
      );
    case 'speaker':
      return (
        <>
          <Path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" {...s} />
          <Path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" {...s} />
        </>
      );
    case 'swap':
      return <Path d="M5 9a7 7 0 0 1 12.2-3.4L19 7.5M19 3.5v4h-4M19 15a7 7 0 0 1-12.2 3.4L5 16.5M5 20.5v-4h4" {...s} />;
    case 'pause':
      return <Path d="M9 5.5v13M15 5.5v13" {...s} strokeWidth={3} />;
    case 'play':
      return <Path d="M7.5 5l11 7-11 7z" {...s} />;
    case 'undo':
      return <Path d="M9 7.5H5V3.5M5.3 7.3A8 8 0 1 1 4 13" {...s} />;
    case 'clear':
      return <Path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10.5 11v5.5M13.5 11v5.5" {...s} />;
    case 'send':
      return <Path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" {...s} strokeWidth={2.8} />;
    case 'home':
      return <Path d="M4 11l8-6.5 8 6.5M6.5 9.5V19.5h11V9.5" {...s} />;
    case 'ask':
      return (
        <>
          <Path d="M8.6 8.4a3.4 3.4 0 1 1 4.6 3.2c-1 .4-1.4 1.1-1.4 2v.9" {...s} strokeWidth={2.8} />
          <Circle cx="11.8" cy="19" r="1.5" fill={color} />
        </>
      );
    case 'scan':
      return (
        <>
          <Path d="M4 8.5V4h4.5M15.5 4H20v4.5M20 15.5V20h-4.5M8.5 20H4v-4.5" {...s} />
          <Rect x="8" y="8" width="8" height="8" rx="1.2" {...s} />
        </>
      );
    case 'cards':
      return (
        <>
          <Rect x="6.5" y="4" width="13" height="15" rx="2" {...s} />
          <Path d="M4 7.5v11A2.5 2.5 0 0 0 6.5 21h9" {...s} />
        </>
      );
    case 'say':
      return (
        <>
          <Path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 13.5z" {...s} />
          <Path d="M9 10h.01M12 10h.01M15 10h.01" {...s} strokeWidth={3} />
        </>
      );
    case 'tutor':
      return (
        <>
          <Circle cx="9" cy="8" r="3.5" {...s} />
          <Path d="M3 20c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5M16.5 6.5a3.5 3.5 0 0 1 0 5M19 4.5a6.5 6.5 0 0 1 0 9" {...s} />
        </>
      );
    case 'learner':
      return <Path d="M7.5 3v18M16.5 3v18M7.5 7h9M7.5 12h9M7.5 17h9" {...s} />;
    case 'words':
      return <Path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5zM20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z" {...s} />;
    case 'offline':
      return <Path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5-2.6M14.5 10.5A10 10 0 0 1 19 13M2 9.5a15 15 0 0 1 4.5-2.8M11 5.2A15 15 0 0 1 22 9.5" {...s} />;
    case 'expand':
      return <Path d="M6 15l6-6 6 6" {...s} strokeWidth={2.8} />;
    case 'collapse':
      return <Path d="M6 9l6 6 6-6" {...s} strokeWidth={2.8} />;
    case 'noPicture':
      return (
        <>
          <Rect x="3.5" y="5" width="17" height="14" rx="2" {...s} />
          <Path d="M3.5 16l5-5 4 4 2.5-2.5 5.5 5.5M3 3l18 18" {...s} />
        </>
      );
    case 'back':
      return <Path d="M15 5l-7 7 7 7" {...s} strokeWidth={2.8} />;
    case 'mic':
      return (
        <>
          <Rect x="9" y="3" width="6" height="11" rx="3" {...s} />
          <Path d="M6 11a6 6 0 0 0 12 0M12 17v3M9 20h6" {...s} />
        </>
      );
    case 'stop':
      return <Rect x="6" y="6" width="12" height="12" rx="2.5" fill={color} stroke="none" />;
    case 'snap':
      return (
        <>
          <Path d="M4 8.5h2.5l1.3-2h8.4l1.3 2H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z" {...s} />
          <Circle cx="12" cy="13" r="3.6" {...s} />
        </>
      );
    case 'point':
      // A hand with only the index finger up, the others curled, so it cannot be read as a rude gesture — "show me which one", the
      // confirm-by-pointing action (the plan: "confirm important information by pointing").
      return (
        <>
          <Path d="M8.2 14V4.8a1.7 1.7 0 0 1 3.4 0V11" {...s} />
          <Path d="M11.6 11.3v-.8a1.6 1.6 0 0 1 3.2 0v1.1" {...s} />
          <Path d="M14.8 11.7v-.4a1.55 1.55 0 0 1 3.1 0v1" {...s} />
          <Path d="M17.9 12.6a1.45 1.45 0 0 1 2.9 0V15c0 3.9-2.6 6.5-6.4 6.5-3 0-4.7-1.1-6-3.2l-3.2-5a1.6 1.6 0 0 1 2.6-1.8L8.2 14" {...s} />
        </>
      );
    case 'guess':
      // A small sparkle: this is a suggestion to confirm, not a label — the
      // same visual family as 'ask', never shown as a settled answer.
      return (
        <>
          <Path d="M12 3.5l1.3 3.6 3.6 1.3-3.6 1.3L12 13.3l-1.3-3.6-3.6-1.3 3.6-1.3z" {...s} strokeWidth={1.8} fill={color} />
          <Path d="M18.3 14l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" {...s} strokeWidth={1.4} fill={color} />
        </>
      );
  }
}
