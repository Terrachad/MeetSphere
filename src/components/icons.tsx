import { useId, type SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & { size?: number };

function Icon({ size = 20, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.25, strokeLinecap: 'butt', strokeLinejoin: 'miter' } as const;

function MicShape() {
  return (
    <>
      <rect x="9.25" y="2.5" width="5.5" height="11" rx="1.2" />
      <path d="M5.75 10.25a6.25 6.25 0 0 0 12.5 0" {...STROKE} />
      <rect x="10.9" y="16.25" width="2.2" height="3.75" />
      <rect x="7.5" y="19.5" width="9" height="2.25" />
    </>
  );
}

function CameraShape() {
  return (
    <>
      <rect x="2.5" y="6" width="13" height="12" rx="1.6" />
      <path d="M17 12 21.5 7.5v9Z" />
    </>
  );
}

/** Draws `children` with a slash through it, cut clear of the shape so it reads at small sizes. */
function Struck({ children }: { children: React.ReactNode }) {
  const mask = useId();
  return (
    <>
      <mask id={mask}>
        <rect width="24" height="24" fill="#fff" />
        <path d="M3 3 21 21" stroke="#000" strokeWidth="5.5" />
      </mask>
      <g mask={`url(#${mask})`}>{children}</g>
      <path d="M3.5 3.5 20.5 20.5" {...STROKE} />
    </>
  );
}

export function MicIcon(props: IconProps) {
  return <Icon {...props}><MicShape /></Icon>;
}

export function MicOffIcon(props: IconProps) {
  return <Icon {...props}><Struck><MicShape /></Struck></Icon>;
}

export function CameraIcon(props: IconProps) {
  return <Icon {...props}><CameraShape /></Icon>;
}

export function CameraOffIcon(props: IconProps) {
  return <Icon {...props}><Struck><CameraShape /></Struck></Icon>;
}

/** The wordmark's bar, with the way out pointing away from it. */
export function LeaveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="3" width="3.5" height="18" rx="0.8" />
      <path d="M10 12h10M15.5 7.5 20 12l-4.5 4.5" {...STROKE} />
    </Icon>
  );
}

/** A screen with the way up out of it. */
export function ScreenIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.75 4.5h16.5v11H3.75z" {...STROKE} />
      <rect x="7.5" y="18.5" width="9" height="2.25" />
      <path d="M12 13V7.25M9 10l3-3 3 3" {...STROKE} />
    </Icon>
  );
}

/** A ring with the wordmark's point inside it. */
export function RecordIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.5" {...STROKE} />
      <circle cx="12" cy="12" r="4" />
    </Icon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 15.5H3.75V3.75H15.5V6.5" {...STROKE} />
      <rect x="8.75" y="8.75" width="12" height="12" rx="1.2" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4 12.5 5 5L20 6.5" {...STROKE} strokeWidth={2.6} />
    </Icon>
  );
}

export function ReactIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" {...STROKE} />
      <rect x="8.4" y="8.5" width="2.3" height="3.4" />
      <rect x="13.3" y="8.5" width="2.3" height="3.4" />
      <path d="M7.9 14.1a4.6 4.6 0 0 0 8.2 0" {...STROKE} />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 9l7 7 7-7" {...STROKE} strokeWidth={2.6} />
    </Icon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 12h16M13 5.5l6.5 6.5-6.5 6.5" {...STROKE} strokeWidth={2.6} />
    </Icon>
  );
}

/** A frame half filled: black and white, or colour. */
export function FocusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="1.6" {...STROKE} />
      <path d="M6 18V6h6v12Z" />
    </Icon>
  );
}

/** A board with one card pinned on it. */
export function BoardIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.6" y="4.6" width="16.8" height="14.8" rx="1.6" {...STROKE} />
      <rect x="7" y="8" width="5.6" height="5.6" />
    </Icon>
  );
}

export function ChatIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.6 4.6h16.8v11.2H10.2L5.4 20v-4.2H3.6Z" {...STROKE} />
      <rect x="7.4" y="8.4" width="9.2" height="2" />
      <rect x="7.4" y="11.6" width="5.6" height="2" />
    </Icon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.6" y="5.2" width="16.8" height="15.2" rx="1.6" {...STROKE} />
      <rect x="3.6" y="5.2" width="16.8" height="4.4" />
      <rect x="7" y="2.6" width="2.2" height="4.4" />
      <rect x="14.8" y="2.6" width="2.2" height="4.4" />
    </Icon>
  );
}

/** A pencil: a sharp body and its point, cut apart, as the copy icon's two sheets are. */
export function PencilIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15.6 3.3 20.7 8.4 9.6 19.5 4.5 14.4Z" />
      <path d="M3.5 15.6 8.4 20.5 2.8 21.2Z" />
    </Icon>
  );
}

/** Off the list: two of the mark's stems crossed, square-ended as its strokes are. */
export function RemoveIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.5 5.5 18.5 18.5M18.5 5.5 5.5 18.5" {...STROKE} />
    </Icon>
  );
}

/** A person, sharp, in front of a background broken into soft dots. */
function BlurShape() {
  return (
    <>
      <circle cx="12" cy="9" r="3.4" />
      <path d="M5.6 20.4a6.4 6.4 0 0 1 12.8 0Z" />
      <rect x="2.6" y="3.4" width="2" height="2" />
      <rect x="2.6" y="8.6" width="2" height="2" />
      <rect x="19.4" y="3.4" width="2" height="2" />
      <rect x="19.4" y="8.6" width="2" height="2" />
    </>
  );
}

export function BlurIcon(props: IconProps) {
  return <Icon {...props}><BlurShape /></Icon>;
}

export function BlurOffIcon(props: IconProps) {
  return <Icon {...props}><Struck><BlurShape /></Struck></Icon>;
}

export function MoreIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3.4" y="10.6" width="3.4" height="3.4" />
      <rect x="10.3" y="10.6" width="3.4" height="3.4" />
      <rect x="17.2" y="10.6" width="3.4" height="3.4" />
    </Icon>
  );
}
