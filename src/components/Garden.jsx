function Flower({ x, y, scale = 1, color = '#ff9274' }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    {[0,72,144,216,288].map(a => <ellipse key={a} transform={`rotate(${a})`} cy="-10" rx="8" ry="11" fill={color}/>)}
    <circle r="7" fill="#ffda59"/><circle cx="-2" cy="-2" r="2" fill="#fff3ac"/>
  </g>
}

function Plant({ stage }) {
  if (!stage) return <g transform="translate(201 166) rotate(14)">
    <path d="M0 -34 C-32 -11 -34 17 -2 19 C28 20 31 -10 0 -34" fill="url(#seed)"/>
    <path d="M-14 -7 Q-13 -13 -6 -19" fill="none" stroke="#ffe0a2" strokeWidth="5" strokeLinecap="round"/>
    <g fill="#603d33"><circle cx="-8" r="2.4"/><circle cx="8" r="2.4"/>
    <path d="M-3 3 Q0 8 3 3" fill="none" stroke="#603d33" strokeWidth="2"/></g>
  </g>
  const height = stage === 1 ? 57 : 91
  return <g transform="translate(200 182)">
    <path d={`M0 0 Q-6 -30 0 ${-height}`} stroke="#287853" strokeWidth="7" strokeLinecap="round" fill="none"/>
    {Array.from({ length:stage === 1 ? 2 : 4 },(_,i) =>
      <g key={i} transform={`translate(0 ${-17-i*15}) scale(${i%2 ? 1 : -1} 1) rotate(${12-i*7})`}>
        <path d="M0 0 Q5 -40 61 -37 Q54 8 0 0" fill="url(#leaf)"/>
        <path d="M0 0 Q20 -21 61 -37 Q54 8 0 0" fill="#258b59" opacity=".53"/>
        <path d="M0 0 Q15 -15 42 -27" fill="none" stroke="#d7f897" strokeWidth="2"/>
      </g>)}
    {stage >= 3 && <Flower x={0} y={-97} scale={1.65}/>}
  </g>
}

export default function Garden({ stage, event }) {
  return <svg className="garden" viewBox="0 0 400 245" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs>
      {[['sky','var(--sky)','var(--haze)'],['grass','#dff588','#63bd76'],['leaf','#b8e965','#39ae61'],['seed','#ffdb83','#bc6739'],['bank','#70cd95','#238572']].map(([id,a,b]) =>
        <linearGradient key={id} id={id} x2="0" y2="1"><stop stopColor={a}/><stop offset="1" stopColor={b}/></linearGradient>)}
      <g id="tree"><path d="M0 0 V-50" stroke="#427761" strokeWidth="5"/><path d="M0 -97 C-18 -97 -34 -19 0 -20 C34 -19 18 -97 0 -97" fill="url(#bank)"/>
        <path d="M0 -20 V-70 M0 -38 L-10 -52 M0 -50 L8 -60" fill="none" stroke="#237e68" strokeWidth="2"/></g>
      <path id="spark" d="M0 -7 Q0 0 6 0 Q0 0 0 7 Q0 0 -6 0 Q0 0 0 -7" fill="#fff9cc"/>
    </defs>
    <rect width="400" height="245" fill="url(#sky)"/>
    <circle cx="310" cy="58" r="42" fill="#fff5c3" opacity=".26"/><circle cx="310" cy="58" r="28" fill="#fff1ad"/>
    <g fill="white" opacity=".72"><path d="M31 65 Q32 51 49 53 C53 30 88 30 92 54 Q109 50 113 65Z"/>
      <path d="M306 79 Q310 67 326 68 Q346 43 361 68 Q379 66 380 79Z"/></g>
    <path d="M0 109 Q71 68 157 128 Q199 164 280 109 Q340 80 400 104 V210 H0" fill="#78c9bc"/>
    <path d="M0 100 Q57 101 128 147 Q256 186 400 103 V220 H0" fill="#47af91"/>
    <path d="M0 170 Q140 146 400 163 V245 H0" fill="#6ecede"/>
    <path d="M0 193 H70 M330 180 H394 M25 221 H89 M327 232 H373 M118 237 H259" stroke="#bef6ee" strokeWidth="3" strokeLinecap="round"/>
    <use href="#tree" transform="translate(66 173) scale(.8)"/><use href="#tree" transform="translate(35 171) scale(1.16)"/>
    <use href="#tree" transform="translate(367 172) scale(.82)"/>
    <ellipse cx="200" cy="204" rx="153" ry="24" fill="#318f9b" opacity=".45"/>
    <ellipse cx="200" cy="190" rx="154" ry="32" fill="url(#bank)"/>
    <ellipse cx="200" cy="179" rx="154" ry="31" fill="url(#grass)"/>
    <ellipse cx="200" cy="182" rx="50" ry="10" fill="#599755" opacity=".45"/>
    <ellipse cx="200" cy="180" rx="39" ry="8" fill="#ae734a"/>
    {[[77,177],[98,185],[119,166],[138,196],[262,193],[293,171],[320,182],[334,173]].map(([x,y],i) =>
      <g key={x} transform={`translate(${x} ${y})`}>
        <path d="M0 0 Q-12 0 -12 -13 Q-3 -10 0 0 Q0 -11 9 -15 Q10 0 0 0" fill="#399657"/>
        {(i%3 === 1 || stage === 4) && <Flower x={0} y={-14} scale={.38} color={i%2 ? '#fff' : '#ffc45c'}/>}
      </g>)}
    {stage === 4 && [97,303].map(x => <g key={x} transform={`translate(${x-113} 70) scale(.565)`}><Plant stage={3}/></g>)}
    <g key={event.id}>
      <g className={event.id ? 'sway' : ''}><Plant stage={stage}/></g>
      {event.id > 0 && [-23,0,23].map((x,i) => <g key={x} transform={`translate(${200+x} ${stage >= 2 ? 88 : 134})`}>
        <path className="rain" style={{ animationDelay:i*.09+'s' }} d="M0 -14 Q-12 2 0 3 Q12 2 0 -14" fill="#299dea" stroke="white"/></g>)}
      {event.bloom && Array.from({length:12},(_,i) => <g key={i} transform={`translate(200 120) rotate(${i*30})`}><use className="burst" href="#spark"/></g>)}
    </g>
    <use href="#spark" x="125" y="106"/><use href="#spark" x="259" y="66"/><use href="#spark" x="286" y="129"/>
  </svg>
}