export default function NapkinIcon({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 64 58" width={size} height={size} fill="none">
      <rect x="12" y="12" width="48" height="44" rx="4" fill="#4a2d94"/>
      <line x1="12" y1="19" x2="60" y2="19" stroke="#3d2574" strokeWidth="1.5"/>
      <line x1="12" y1="26" x2="60" y2="26" stroke="#3d2574" strokeWidth="1.5"/>
      <line x1="12" y1="33" x2="60" y2="33" stroke="#3d2574" strokeWidth="1.5"/>
      <line x1="12" y1="40" x2="60" y2="40" stroke="#3d2574" strokeWidth="1.5"/>
      <rect x="2" y="2" width="48" height="44" rx="4" fill="#6c44c5"/>
      <line x1="2" y1="17" x2="50" y2="17" stroke="rgba(255,255,255,0.13)" strokeWidth="1"/>
      <line x1="2" y1="32" x2="50" y2="32" stroke="rgba(255,255,255,0.13)" strokeWidth="1"/>
    </svg>
  );
}
