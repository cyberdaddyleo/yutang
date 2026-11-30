/** A fish under a brush stroke: the mark of the painted tank. Drawn to sit beside the lucide icons. */
export default function TankIcon({size=24,strokeWidth=1.5,...props}){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
  <path d="M3.2 13.6c2.6-3.4 6-4.9 9.6-4.4 2.5.4 4.6 1.9 6 4.4-1.4 2.5-3.5 4-6 4.4-3.6.5-7-1-9.6-4.4Z"/>
  <path d="M18.8 13.6l2.6-2.5v5l-2.6-2.5Z"/>
  <circle cx="7.6" cy="12.9" r=".7" fill="currentColor" stroke="none"/>
  <path d="M11.2 9.4c.4 1.3.4 6.9 0 8.4"/>
  <path d="M6.5 5.2c2.6-1.3 6.8-1.6 11.2-.6"/>
 </svg>
}
