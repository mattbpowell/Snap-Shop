const baseProps = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round'
}

function make(children) {
  return function IconComponent({ size = 20, className = '', strokeWidth, ...rest }) {
    return (
      <svg
        {...baseProps}
        width={size}
        height={size}
        strokeWidth={strokeWidth ?? baseProps.strokeWidth}
        className={className}
        aria-hidden="true"
        focusable="false"
        {...rest}
      >
        {children}
      </svg>
    )
  }
}

export const CameraIcon = make(
  <>
    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
    <circle cx="12" cy="13" r="3.5" />
  </>
)

export const ImageIcon = make(
  <>
    <rect x="3" y="3" width="18" height="18" rx="2.5" />
    <circle cx="9" cy="9" r="1.75" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </>
)

export const ScanTextIcon = make(
  <>
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <path d="M7 9h10M7 13h7M7 17h4" />
  </>
)

export const CheckIcon = make(<polyline points="20 6 9 17 4 12" />)

export const XIcon = make(
  <>
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </>
)

export const ChevronRightIcon = make(<polyline points="9 18 15 12 9 6" />)
export const ChevronLeftIcon = make(<polyline points="15 18 9 12 15 6" />)
export const ChevronDownIcon = make(<polyline points="6 9 12 15 18 9" />)

export const FlagIcon = make(
  <>
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
    <line x1="4" y1="22" x2="4" y2="15" />
  </>
)

export const PlusIcon = make(
  <>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </>
)

export const MoreIcon = make(
  <>
    <circle cx="12" cy="5" r="1.2" />
    <circle cx="12" cy="12" r="1.2" />
    <circle cx="12" cy="19" r="1.2" />
  </>
)

export const ClockIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <polyline points="12 7 12 12 15 14" />
  </>
)

export const SparkleIcon = make(
  <>
    <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    <circle cx="12" cy="12" r="3" />
  </>
)

export const GripIcon = make(
  <>
    <circle cx="9" cy="7" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="7" r="1" fill="currentColor" stroke="none" />
    <circle cx="9" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="9" cy="17" r="1" fill="currentColor" stroke="none" />
    <circle cx="15" cy="17" r="1" fill="currentColor" stroke="none" />
  </>
)

export const PrintIcon = make(
  <>
    <polyline points="6 9 6 2 18 2 18 9" />
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="8" rx="1" />
  </>
)

// Camera whose lens is a checkmark — "snap" + "shop".
export const LogoMark = make(
  <>
    <path d="M8.5 5.5 9.8 3.8A1.5 1.5 0 0 1 11 3.2h2a1.5 1.5 0 0 1 1.2.6l1.3 1.7H19a2.5 2.5 0 0 1 2.5 2.5v9.5A2.5 2.5 0 0 1 19 20H5a2.5 2.5 0 0 1-2.5-2.5V8A2.5 2.5 0 0 1 5 5.5z" />
    <path d="m9 12.6 2.1 2.1 4-4.2" strokeWidth="2.2" />
  </>
)

// Camera aperture — for the Snap action.
export const ApertureIcon = make(
  <>
    <circle cx="12" cy="12" r="9.5" />
    <path d="m14.31 8 5.74 9.94M9.69 8h11.48M7.38 12l5.74-9.94M9.69 16 3.95 6.06M14.31 16H2.83M16.62 12l-5.74 9.94" />
  </>
)

export const HomeIcon = make(
  <>
    <path d="M3.5 10.5 12 3.5l8.5 7" />
    <path d="M5.5 9v10a1.5 1.5 0 0 0 1.5 1.5h3.5V15h3v5.5H17a1.5 1.5 0 0 0 1.5-1.5V9" />
  </>
)

export const CartIcon = make(
  <>
    <circle cx="9" cy="20" r="1.4" />
    <circle cx="18" cy="20" r="1.4" />
    <path d="M2.5 3h2.6l2.4 11.2a1.8 1.8 0 0 0 1.8 1.4h8.4a1.8 1.8 0 0 0 1.8-1.4L21 7H6" />
  </>
)

export const UploadIcon = make(
  <>
    <rect x="3" y="3" width="18" height="18" rx="4" />
    <path d="M12 16V8M8.5 11.5 12 8l3.5 3.5" />
  </>
)

export const TrashIcon = make(
  <>
    <path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 1.8h7a2 2 0 0 0 2-1.8l1-12M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" />
  </>
)

// Filled four-point sparkle — the "AI did this" mark.
export function SparkleFilledIcon({ size = 16, className = '', ...rest }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" className={className} aria-hidden="true" focusable="false" {...rest}>
      <path d="M12 1.5c.5 5.4 5.1 10 10.5 10.5-5.4.5-10 5.1-10.5 10.5-.5-5.4-5.1-10-10.5-10.5C6.9 11.5 11.5 6.9 12 1.5z" />
      <path d="M19.5 1.5c.2 1.6 1.4 2.8 3 3-1.6.2-2.8 1.4-3 3-.2-1.6-1.4-2.8-3-3 1.6-.2 2.8-1.4 3-3z" opacity=".7" />
    </svg>
  )
}
