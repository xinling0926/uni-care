interface Props {
  size?: number;
  showText?: boolean;
  /** "default" = coral + navy (on light bg), "banner" = coral + white (on navy bg) */
  variant?: "default" | "banner";
}

export default function UniCareLogo({ size = 120, showText = true, variant = "default" }: Props) {
  const w = size;
  const h = showText ? size * 1.18 : size;
  const rightColor = variant === "banner" ? "#FFFFFF" : "#2D4B7E";
  const textColor  = variant === "banner" ? "#FFFFFF" : "#2D4B7E";

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 235" width={w} height={h}>
      {/* Full heart — coral (left/outer figure) */}
      <path d="M 105,64
               C 98,46 78,32 62,35
               C 37,40 17,64 17,92
               C 17,132 57,167 105,197
               C 153,167 193,132 193,92
               C 193,64 173,40 148,35
               C 132,32 112,46 105,64 Z"
            fill="#E8735A"/>

      {/* Coral head — upper left */}
      <circle cx="62" cy="37" r="25" fill="#E8735A"/>

      {/* Right lobe — navy (right/inner figure) */}
      <path d="M 105,64
               C 112,46 132,32 148,35
               C 173,40 193,64 193,92
               C 193,132 153,167 105,197 Z"
            fill={rightColor}/>

      {/* Navy head — upper right, slightly smaller */}
      <circle cx="148" cy="40" r="21" fill={rightColor}/>

      {showText && (
        <text x="105" y="224" textAnchor="middle" fill={textColor}
              fontFamily="system-ui,-apple-system,Helvetica Neue,sans-serif"
              fontSize="15" fontWeight="800" letterSpacing="3">UNI-CARE</text>
      )}
    </svg>
  );
}
