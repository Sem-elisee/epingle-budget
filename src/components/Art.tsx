import type { ReactElement, ReactNode } from 'react'
import { TINTS } from '../lib/tints'
import type { Scene, Tint } from '../lib/types'

type P = { bg: string; a: string; d: string }
const W = '#fff'

/** Papiers découpés, dessinés dans un cadre de 200 × 240 recadré au centre. */
const DRAW: Record<Scene, (c: P) => ReactElement> = {
  courses: ({ a, d, bg }) => (
    <>
      <circle cx="62" cy="150" r="54" fill={a} />
      <path d="M62 98c-2-22 8-36 26-42" stroke={d} strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M70 82c4-26 30-36 54-28-6 24-30 38-54 28Z" fill={d} />
      <path d="M96 184a62 62 0 0 0 112-54Z" fill={W} />
      <path d="M108 180a49 49 0 0 0 88-43Z" fill={a} />
      <g fill={d}><circle cx="140" cy="183" r="4" /><circle cx="158" cy="186" r="4" /><circle cx="171" cy="170" r="4" /></g>
      <circle cx="42" cy="134" r="10" fill={bg} />
      <circle cx="160" cy="86" r="17" fill={d} /><circle cx="184" cy="66" r="17" fill={a} />
    </>
  ),
  maison: ({ a, d, bg }) => (
    <>
      <circle cx="152" cy="62" r="30" fill={W} />
      <path d="M24 134 92 70l68 64v106H24Z" fill={a} />
      <path d="M8 138 92 58l84 80-14 14-70-66-70 66Z" fill={d} />
      <path d="M72 240v-54a20 20 0 0 1 40 0v54Z" fill={bg} />
      <rect x="126" y="156" width="22" height="26" fill={W} /><rect x="36" y="156" width="22" height="26" fill={W} />
      <path d="M182 240c-22-30-18-68 4-88 22 24 26 60 10 88Z" fill={d} />
    </>
  ),
  transport: ({ a, d }) => (
    <>
      <circle cx="54" cy="96" r="28" fill={W} />
      <path d="M0 148c40-46 78-40 108-12s60 20 92-14v118H0Z" fill={a} />
      <path d="M62 240c0-44 74-46 74-78 0-20-26-22-26-38h16c4 16 40 14 40 42 0 34-40 40-36 74Z" fill={d} />
      <path d="M97 232c4-24 30-30 44-48" stroke={W} strokeWidth="4" strokeDasharray="11 10" fill="none" />
      <path d="M124 92h40a10 10 0 0 1 10 10v20h-60v-20a10 10 0 0 1 10-10Z" fill={d} />
      <rect x="122" y="99" width="19" height="12" fill={W} /><rect x="147" y="99" width="19" height="12" fill={W} />
      <circle cx="127" cy="123" r="7" fill={W} /><circle cx="161" cy="123" r="7" fill={W} />
    </>
  ),
  resto: ({ a, d, bg }) => (
    <>
      <path d="M126 30 98 140M150 34l-40 106" stroke={d} strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="100" cy="134" rx="82" ry="22" fill={W} />
      <circle cx="68" cy="124" r="21" fill={a} /><circle cx="68" cy="124" r="9" fill={bg} />
      <path d="M96 132c8-24 40-26 52-4Z" fill={a} />
      <path d="M18 136h164c0 48-30 76-82 76s-82-28-82-76Z" fill={d} />
      <path d="M32 162c22 16 44-10 68 4s46-12 68-2" stroke={bg} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M40 88c-10-14 10-20 0-36M66 82c-8-12 8-18 0-32" stroke={W} strokeWidth="6" fill="none" strokeLinecap="round" />
    </>
  ),
  loisirs: ({ a, d, bg }) => (
    <>
      <path d="M0 0h52L122 240H40Z" fill={W} opacity=".55" /><path d="M200 0h-46L64 240h90Z" fill={W} opacity=".55" />
      <circle cx="100" cy="112" r="56" fill={a} />
      <path d="M100 56v112M44 112h112M58 76c28 16 56 16 84 0M58 148c28-16 56-16 84 0M100 56c-40 30-40 82 0 112M100 56c40 30 40 82 0 112" stroke={bg} strokeWidth="3.5" fill="none" />
      <path d="M100 0v56" stroke={d} strokeWidth="5" />
      <path d="M0 240c10-34 34-40 46-14 10-34 40-34 52-2 10-34 42-32 52-2 12-28 40-24 50 18Z" fill={d} />
      <g fill={d}><circle cx="28" cy="64" r="6" /><circle cx="176" cy="74" r="8" /><circle cx="166" cy="34" r="4" /></g>
    </>
  ),
  sante: ({ a, d, bg }) => (
    <>
      <path d="M100 206C22 152 14 108 34 82c20-24 52-18 66 10 14-28 46-34 66-10 20 26 12 70-66 124Z" fill={a} />
      <path d="M16 136h48l14-30 22 58 16-36 8 8h60" stroke={W} strokeWidth="8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <g transform="rotate(-35 154 52)"><rect x="118" y="36" width="72" height="32" rx="16" fill={d} /><path d="M154 36h20a16 16 0 0 1 0 32h-20Z" fill={W} /></g>
      <circle cx="38" cy="42" r="14" fill={d} /><path d="M31 42h14" stroke={bg} strokeWidth="3" />
    </>
  ),
  shopping: ({ a, d, bg }) => (
    <>
      <circle cx="42" cy="92" r="32" fill={W} />
      <path d="M44 96h122l14 144H30Z" fill={a} />
      <path d="M74 124V84a31 31 0 0 1 62 0v40" stroke={d} strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M36 176c30-22 44 14 70 0s42-16 67-2l7 66H30Z" fill={d} />
      <circle cx="105" cy="206" r="15" fill={bg} />
      <path d="m170 40 6 14 14 6-14 6-6 14-6-14-14-6 14-6Z" fill={d} />
    </>
  ),
  abos: ({ a, d, bg }) => (
    <>
      <circle cx="160" cy="58" r="42" fill={W} />
      <rect x="18" y="70" width="146" height="100" rx="14" fill={d} />
      <path d="M30 158c22-44 40-44 56-18 16-34 40-30 66 18Z" fill={a} /><circle cx="122" cy="98" r="11" fill={bg} />
      <path d="M72 170h38l8 26H64Z" fill={d} />
      <rect x="126" y="118" width="56" height="102" rx="12" fill={a} /><rect x="134" y="130" width="40" height="70" rx="3" fill={W} />
      <path d="m147 151 18 13-18 13Z" fill={d} />
    </>
  ),
  voyage: ({ a, d, bg }) => (
    <>
      <circle cx="134" cy="78" r="40" fill={W} />
      <path d="M0 132c24-16 44-16 66 0s46 16 68 0 44-14 66 0v108H0Z" fill={a} />
      <path d="M0 176c24-14 44-14 66 0s46 14 68 0 44-12 66 0v64H0Z" fill={d} />
      <path d="M56 158h84c-6 22-18 30-42 30s-36-8-42-30Z" fill={W} /><path d="M94 152V76c-26 20-36 44-38 76ZM102 152V92c20 14 30 34 32 60Z" fill={d} />
      <path d="M12 212c20-10 34-10 52 0s36 10 54 0" stroke={bg} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M26 54q10-11 18 0 8-11 18 0M54 32q7-8 13 0 6-8 13 0" stroke={d} strokeWidth="4" fill="none" strokeLinecap="round" />
    </>
  ),
  cadeau: ({ a, d, bg }) => (
    <>
      <path d="M100 98C58 98 36 74 48 54s46-4 52 44c6-48 40-64 52-44s-10 44-52 44Z" fill={d} />
      <rect x="22" y="94" width="156" height="38" fill={W} /><rect x="34" y="132" width="132" height="108" fill={a} />
      <rect x="86" y="94" width="28" height="146" fill={d} />
      <g fill={bg}><circle cx="58" cy="160" r="8" /><circle cx="142" cy="172" r="8" /><circle cx="60" cy="204" r="8" /><circle cx="142" cy="214" r="8" /></g>
    </>
  ),
  etudes: ({ a, d, bg }) => (
    <>
      <circle cx="146" cy="66" r="36" fill={W} />
      <rect x="20" y="182" width="160" height="32" fill={d} /><rect x="32" y="150" width="136" height="32" fill={W} /><rect x="24" y="116" width="126" height="34" fill={a} />
      <path d="M36 116 58 40l28 8-20 68Z" fill={d} /><path d="M40 190h50M40 126v14M50 126v14" stroke={bg} strokeWidth="5" />
      <path d="M150 158h-34v16h34Z" fill={a} />
    </>
  ),
  autre: ({ a, d }) => (
    <>
      <path d="M20 40c40-34 82-8 70 34s-60 50-78 18 -10-36 8-52Z" fill={a} />
      <path d="M118 46h64v64a64 64 0 0 1-64-64Z" fill={d} /><circle cx="140" cy="166" r="46" fill={W} /><circle cx="140" cy="166" r="20" fill={a} />
      <path d="M12 220c0-46 20-74 56-88 14 42-4 78-56 88Z" fill={d} />
    </>
  ),
  salaire: ({ a, d, bg }) => (
    <>
      <circle cx="100" cy="78" r="52" fill={W} />
      <path d="M100 190V84" stroke={d} strokeWidth="8" strokeLinecap="round" />
      <path d="M100 116C54 120 34 92 34 58c40-2 66 18 66 58Z" fill={a} /><path d="M100 146c42 4 64-20 66-54-38-2-64 16-66 54Z" fill={d} />
      <path d="M44 184h112l-14 56H58Z" fill={a} /><rect x="36" y="172" width="128" height="22" fill={d} />
      <circle cx="100" cy="218" r="11" fill={bg} />
    </>
  ),
  epargne: ({ a, d, bg }) => (
    <>
      <circle cx="104" cy="50" r="27" fill={W} /><circle cx="104" cy="50" r="15" fill={a} />
      <path d="M66 190h24v34H66ZM122 190h24v34h-24Z" fill={d} />
      <path d="M172 134c18 2 20-18 8-20" stroke={d} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M52 100 48 72c16 0 28 8 34 20Z" fill={d} />
      <ellipse cx="106" cy="148" rx="70" ry="56" fill={a} />
      <rect x="22" y="132" width="34" height="38" rx="12" fill={d} /><g fill={bg}><circle cx="33" cy="146" r="3.5" /><circle cx="33" cy="157" r="3.5" /></g>
      <path d="M84 104h42" stroke={d} strokeWidth="8" strokeLinecap="round" /><circle cx="68" cy="130" r="6" fill={d} />
      <path d="M104 172c16 12 36 8 46-6" stroke={bg} strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  eglise: ({ a, d, bg }) => (
    <>
      <circle cx="156" cy="66" r="32" fill={W} />
      <path d="M96 156 148 118l52 38v84H96Z" fill={a} /><path d="m90 160 58-46 60 46-8 10-52-40-50 40Z" fill={d} />
      <path d="M36 118h68v122H36Z" fill={W} /><path d="M70 54 112 122H28Z" fill={d} />
      <path d="M70 18v40M57 31h26" stroke={d} strokeWidth="7" strokeLinecap="round" />
      <circle cx="70" cy="142" r="12" fill={a} />
      <path d="M52 240v-46a18 18 0 0 1 36 0v46Z" fill={d} />
      <path d="M122 206v-20a10 10 0 0 1 20 0v20ZM158 206v-20a10 10 0 0 1 20 0v20Z" fill={bg} />
    </>
  ),
  mosquee: ({ a, d, bg }) => (
    <>
      <path d="M150 34a30 30 0 1 0 22 48 24 24 0 1 1-22-48Z" fill={W} />
      <path d="M18 96h26v144H18Z" fill={W} /><path d="M12 92h38v10H12ZM31 40c14 16 16 30 13 52H18c-3-22-1-36 13-52Z" fill={d} />
      <path d="M118 78c10 20 54 34 54 74H64c0-40 44-54 54-74Z" fill={a} /><path d="M118 80V62" stroke={d} strokeWidth="6" strokeLinecap="round" />
      <rect x="56" y="150" width="144" height="90" fill={d} />
      <path d="M98 240v-40c0-14 12-18 20-28 8 10 20 14 20 28v40Z" fill={bg} />
      <path d="M68 206v-16c0-7 5-9 9-14 4 5 9 7 9 14v16ZM152 206v-16c0-7 5-9 9-14 4 5 9 7 9 14v16Z" fill={a} />
    </>
  ),
  don: ({ a, d, bg }) => (
    <>
      <circle cx="102" cy="88" r="62" fill={W} />
      <path d="M102 134C56 102 52 76 64 62c12-13 30-10 38 7 8-17 26-20 38-7 12 14 8 40-38 72Z" fill={a} />
      <path d="M0 176c30-22 52-20 74-6h38a13 13 0 0 1 0 26H86l40-2 42-26c14-8 26 6 15 18l-46 40c-6 5-12 6-20 6H0Z" fill={d} />
      <path d="M78 196h34" stroke={bg} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  enfants: ({ a, d, bg }) => (
    <>
      <circle cx="58" cy="54" r="24" fill={d} /><circle cx="142" cy="54" r="24" fill={d} /><circle cx="58" cy="54" r="11" fill={bg} /><circle cx="142" cy="54" r="11" fill={bg} />
      <path d="M36 240c-6-62 22-92 64-92s70 30 64 92Z" fill={d} /><ellipse cx="100" cy="212" rx="36" ry="40" fill={bg} />
      <circle cx="100" cy="98" r="58" fill={a} /><ellipse cx="100" cy="118" rx="28" ry="22" fill={W} />
      <path d="M90 108h20l-10 11Z" fill={d} /><path d="M100 119v6M88 126c6 6 18 6 24 0" stroke={d} strokeWidth="4" fill="none" strokeLinecap="round" />
      <circle cx="76" cy="88" r="6.5" fill={d} /><circle cx="124" cy="88" r="6.5" fill={d} />
      <path d="m100 164-26-14v28ZM100 164l26-14v28Z" fill={W} /><circle cx="100" cy="164" r="7" fill={a} />
    </>
  ),
  animaux: ({ a, d, bg }) => (
    <>
      <circle cx="154" cy="62" r="34" fill={W} />
      <path d="M144 224c44 2 50-44 30-62" stroke={d} strokeWidth="15" fill="none" strokeLinecap="round" />
      <path d="M44 240c-8-66 12-104 52-104s62 42 54 104Z" fill={d} />
      <path d="M44 62 72 80h40l28-18c8 28 6 50-2 66-10 18-28 26-46 26s-36-8-46-26c-8-16-10-38-2-66Z" fill={a} />
      <circle cx="74" cy="108" r="6.5" fill={d} /><circle cx="110" cy="108" r="6.5" fill={d} /><path d="M85 122h14l-7 8Z" fill={d} />
      <path d="M58 124 32 120M58 132l-24 6M126 124l26-4M126 132l24 6" stroke={W} strokeWidth="4" strokeLinecap="round" />
      <path d="M78 168h32l-16 40Z" fill={bg} />
    </>
  ),
  sport: ({ a, d, bg }) => (
    <>
      <path d="M0 196h200v44H0Z" fill={d} />
      <circle cx="82" cy="126" r="66" fill={W} />
      <path d="m82 102 24 18-9 28H67l-9-28Z" fill={d} />
      <path d="M82 102V62M106 120l38-14M97 148l24 34M67 148l-24 34M58 120l-38-14" stroke={d} strokeWidth="5" />
      <path d="m64 63 18 14 18-14c-12-4-24-4-36 0ZM147 112l-13 14 9 26c6-12 7-28 4-40ZM17 112l13 14-9 26c-6-12-7-28-4-40Z" fill={d} />
      <path d="M150 30h34v28a17 17 0 0 1-34 0Z" fill={a} /><path d="M150 36h-10c0 14 4 20 12 22M184 36h10c0 14-4 20-12 22M167 74v16M154 92h26" stroke={a} strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M20 218h52M100 218h80" stroke={bg} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  telephone: ({ a, d, bg }) => (
    <>
      <circle cx="48" cy="170" r="38" fill={a} />
      <rect x="50" y="34" width="96" height="180" rx="18" fill={d} /><rect x="59" y="52" width="78" height="138" rx="6" fill={W} /><circle cx="98" cy="202" r="6" fill={bg} />
      <path d="M70 72h40a8 8 0 0 1 8 8v16a8 8 0 0 1-8 8H88l-12 11v-11h-6a8 8 0 0 1-8-8V80a8 8 0 0 1 8-8Z" fill={a} />
      <path d="M88 128h38a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8v11l-12-11H88a8 8 0 0 1-8-8v-14a8 8 0 0 1 8-8Z" fill={d} />
      <path d="M158 62c14 16 14 38 0 54M174 46c24 26 24 60 0 86" stroke={a} strokeWidth="8" fill="none" strokeLinecap="round" />
    </>
  ),
  energie: ({ a, d, bg }) => (
    <>
      <path d="M100 8v18M30 38l13 13M170 38l-13 13M6 106h18M176 106h18" stroke={W} strokeWidth="8" strokeLinecap="round" />
      <path d="M100 40a62 62 0 0 0-36 112c8 7 12 16 12 26h48c0-10 4-19 12-26a62 62 0 0 0-36-112Z" fill={a} />
      <path d="M112 66 74 116h22l-8 38 40-52h-24Z" fill={W} />
      <path d="M74 184h52v14H74ZM78 204h44v12H78Z" fill={d} /><path d="M86 220h28c-2 9-7 13-14 13s-12-4-14-13Z" fill={d} />
      <circle cx="60" cy="92" r="6" fill={bg} />
    </>
  ),
  eau: ({ a, d, bg }) => (
    <>
      <circle cx="150" cy="140" r="38" fill={W} />
      <path d="M0 62h66V44h34v18c36 0 56 18 56 52h-34c0-14-8-20-22-20H0Z" fill={d} /><path d="M52 24h62" stroke={d} strokeWidth="14" strokeLinecap="round" /><path d="M83 26v24" stroke={d} strokeWidth="10" />
      <path d="M139 124c18 24 25 34 25 46a25 25 0 0 1-50 0c0-12 7-22 25-46Z" fill={a} /><path d="M128 172a12 12 0 0 0 11 11" stroke={bg} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M0 206c24-14 44-14 66 0s46 14 68 0 44-14 66 0v34H0Z" fill={a} /><path d="M20 226c14-8 26-8 40 0" stroke={bg} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M44 120c11 15 15 21 15 28a15 15 0 0 1-30 0c0-7 4-13 15-28Z" fill={W} />
    </>
  ),
  beaute: ({ a, d, bg }) => (
    <>
      <circle cx="76" cy="84" r="62" fill={d} /><circle cx="76" cy="84" r="49" fill={W} /><path d="M66 144h20v96H66Z" fill={d} />
      <path d="M48 92c4-22 16-34 34-38" stroke={bg} strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M132 156h40v84h-40Z" fill={d} /><path d="M137 128h30v30h-30Z" fill={W} /><path d="M140 128V92l24-14v50Z" fill={a} />
      <path d="M20 240c-6-26 4-44 22-52 14 18 14 38 2 52Z" fill={a} />
      <path d="m168 26 6 14 14 6-14 6-6 14-6-14-14-6 14-6Z" fill={a} />
    </>
  ),
  vetements: ({ a, d, bg }) => (
    <>
      <circle cx="152" cy="54" r="32" fill={W} />
      <path d="M100 66V52c0-8 12-8 12-18a12 12 0 0 0-24 0" stroke={d} strokeWidth="6" fill="none" strokeLinecap="round" /><path d="m36 98 64-34 64 34" stroke={d} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M72 84c10 18 46 18 56 0l32 12 32 44-28 20-14-16v96H50v-96l-14 16-28-20 32-44Z" fill={a} />
      <path d="M50 172h100v18H50ZM50 204h100v18H50Z" fill={d} /><path d="M72 84c10 18 46 18 56 0" stroke={bg} strokeWidth="6" fill="none" />
    </>
  ),
  voiture: ({ a, d, bg }) => (
    <>
      <circle cx="148" cy="62" r="34" fill={W} />
      <path d="M0 158c30-40 60-46 92-22s70 14 108-20v124H0Z" fill={a} opacity=".55" /><path d="M0 196h200v44H0Z" fill={d} />
      <path d="M50 130 70 94c3-6 8-8 14-8h42c6 0 11 2 15 7l28 37Z" fill={d} /><path d="M66 128 80 102h20v26ZM108 102h18l20 26h-38Z" fill={W} />
      <path d="M14 144a16 16 0 0 1 16-16h134c14 0 24 10 24 24v30H14Z" fill={a} /><path d="M176 144h12v14h-12Z" fill={W} /><path d="M14 146h12v12H14Z" fill={d} />
      <g fill={d}><circle cx="54" cy="184" r="21" /><circle cx="148" cy="184" r="21" /></g><g fill={bg}><circle cx="54" cy="184" r="9" /><circle cx="148" cy="184" r="9" /></g>
      <path d="M22 222h36M82 222h36M142 222h36" stroke={bg} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  carburant: ({ a, d, bg }) => (
    <>
      <circle cx="156" cy="60" r="32" fill={W} />
      <path d="M36 50a14 14 0 0 1 14-14h62a14 14 0 0 1 14 14v176H36Z" fill={a} /><path d="M24 218h114v22H24Z" fill={d} /><rect x="50" y="54" width="62" height="44" rx="5" fill={W} />
      <path d="M126 130h12c10 0 14 6 14 14v44a14 14 0 0 0 28 0V108l-26-26" stroke={d} strokeWidth="9" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M164 100h24v28h-14a10 10 0 0 1-10-10Z" fill={d} />
      <path d="M81 120c18 24 25 34 25 46a25 25 0 0 1-50 0c0-12 7-22 25-46Z" fill={d} /><path d="M70 168a12 12 0 0 0 11 11" stroke={bg} strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M62 84h38" stroke={a} strokeWidth="6" strokeLinecap="round" />
    </>
  ),
  banque: ({ a, d, bg }) => (
    <>
      <circle cx="100" cy="66" r="54" fill={W} />
      <path d="M100 42 186 96H14Z" fill={d} /><circle cx="100" cy="78" r="11" fill={bg} />
      <path d="M22 96h156v18H22Z" fill={a} /><path d="M32 114h22v72H32ZM89 114h22v72H89ZM146 114h22v72h-22Z" fill={W} />
      <path d="M58 114h27v72H58ZM115 114h27v72h-27Z" fill={a} /><path d="M20 186h160v18H20ZM6 204h188v36H6Z" fill={d} />
      <path d="M24 222h152" stroke={bg} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  mariage: ({ a, d, bg }) => (
    <>
      <circle cx="100" cy="132" r="78" fill={W} />
      <circle cx="74" cy="152" r="42" fill="none" stroke={a} strokeWidth="15" /><circle cx="128" cy="152" r="42" fill="none" stroke={d} strokeWidth="15" />
      <path d="M84.9 111.4A42 42 0 0 1 112.1 134.3" stroke={a} strokeWidth="15" fill="none" />
      <path d="M52 72h44l14 18-36 32-36-32Z" fill={d} /><path d="M60 90h28l-14 24Z" fill={bg} />
      <path d="M158 62c-22-15-24-28-18-35 6-6 14-5 18 4 4-9 12-10 18-4 6 7 4 20-18 35Z" fill={a} />
      <g fill={a}><circle cx="24" cy="44" r="7" /><circle cx="110" cy="28" r="6" /><circle cx="180" cy="214" r="8" /></g>
    </>
  ),
  urgence: ({ a, d, bg }) => (
    <>
      <path d="M100 110v90a18 18 0 0 0 36 0" stroke={d} strokeWidth="9" fill="none" strokeLinecap="round" />
      <path d="M12 126a88 88 0 0 1 176 0c-14-14-30-14-44 0-14-14-30-14-44 0-14-14-30-14-44 0-14-14-30-14-44 0Z" fill={a} />
      <path d="M100 38c-30 20-44 50-44 88 14-14 30-14 44 0 14-14 30-14 44 0 0-38-14-68-44-88Z" fill={d} /><path d="M100 38V22" stroke={d} strokeWidth="8" strokeLinecap="round" />
      <g stroke={W} strokeWidth="7" strokeLinecap="round"><path d="M34 158l-8 22M62 176l-8 22M160 158l-8 22M36 206l-6 16M176 196l-8 22" /></g>
      <path d="M36 98c6-14 14-24 24-32" stroke={bg} strokeWidth="6" fill="none" strokeLinecap="round" />
    </>
  ),
  cafe: ({ a, d, bg }) => (
    <>
      <circle cx="92" cy="92" r="64" fill={W} />
      <path d="M72 92c-12-16 12-24 0-44M104 92c-12-16 12-24 0-44" stroke={a} strokeWidth="8" fill="none" strokeLinecap="round" />
      <path d="M148 130h10a22 22 0 0 1 0 44h-18" stroke={d} strokeWidth="12" fill="none" />
      <path d="M30 110h122v42c0 34-24 54-61 54s-61-20-61-54Z" fill={d} /><path d="M30 132h122v14H30Z" fill={a} />
      <path d="M10 208h164c-6 14-18 20-34 20H44c-16 0-28-6-34-20Z" fill={a} />
      <path d="M56 162c2 14 10 22 22 26" stroke={bg} strokeWidth="6" fill="none" strokeLinecap="round" />
    </>
  ),
  travaux: ({ a, d, bg }) => (
    <>
      <circle cx="54" cy="66" r="36" fill={W} />
      <path d="M0 172h200v68H0Z" fill={a} /><path d="M0 194h200M60 172v22M140 172v22M100 194v24M30 194v24M170 194v24M0 218h200" stroke={bg} strokeWidth="5" />
      <g transform="rotate(38 104 110)"><path d="M95 74h20v122a10 10 0 0 1-20 0Z" fill={a} /><path d="M62 40h66c16 0 26 8 32 22h-24l-8 16H62Z" fill={d} /><path d="M95 150h20v46a10 10 0 0 1-20 0Z" fill={W} /></g>
      <path d="M160 172v-34M150 136h20" stroke={d} strokeWidth="7" strokeLinecap="round" />
    </>
  ),
  musique: ({ a, d, bg }) => (
    <>
      <circle cx="84" cy="128" r="74" fill={d} /><circle cx="84" cy="128" r="56" fill="none" stroke={a} strokeWidth="3" /><circle cx="84" cy="128" r="43" fill="none" stroke={a} strokeWidth="3" />
      <circle cx="84" cy="128" r="26" fill={a} /><circle cx="84" cy="128" r="7" fill={bg} />
      <path d="M134 170V56l46-14v112" stroke={W} strokeWidth="9" fill="none" strokeLinejoin="round" /><path d="M134 56l46-14v20l-46 14Z" fill={W} />
      <ellipse cx="120" cy="172" rx="19" ry="14" fill={W} /><ellipse cx="166" cy="156" rx="19" ry="14" fill={W} />
      <circle cx="30" cy="36" r="8" fill={a} /><circle cx="100" cy="30" r="6" fill={a} />
    </>
  ),
}

export function Art({ scene, tint, photo }: { scene: Scene; tint: Tint; photo?: string }) {
  if (photo) return <img src={photo} alt="" className="absolute inset-0 size-full object-cover" />
  const c = TINTS[tint] ?? TINTS.rose
  const draw = DRAW[scene] ?? DRAW.autre
  return (
    <svg viewBox="0 0 200 240" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
      <rect width="200" height="240" fill={c.bg} />
      {draw(c)}
    </svg>
  )
}

/**
 * Le principe d'Épingle : la couleur, c'est ce qui reste.
 * `level` va de 0 (vide, image délavée) à 1 (pleine couleur) et se remplit par le bas.
 */
function Level({ level, children }: { level: number; children: ReactNode }) {
  const l = Math.min(1, Math.max(0, level))
  return (
    <>
      <div className="washed absolute inset-0">{children}</div>
      <div className="level absolute inset-0" style={{ clipPath: `inset(${((1 - l) * 100).toFixed(1)}% 0 0 0)` }}>{children}</div>
      {l > 0.02 && l < 0.98 && <div className="level-line absolute inset-x-0 h-[3px] bg-white" style={{ bottom: `${l * 100}%` }} />}
    </>
  )
}

export function LevelArt({ level, ...art }: { level: number; scene: Scene; tint: Tint; photo?: string }) {
  return <Level level={level}><Art {...art} /></Level>
}

const fir = (x: number, y: number, k: number, fill: string) =>
  <path key={x} transform={`translate(${x} ${y}) scale(${k})`} d="M0-104 26-62H15L36-28H22L46 8H7v18H-7V8h-39l24-36h-14l21-34h-11Z" fill={fill} />
const tree = (x: number, y: number, k: number, trunk: string, crown: string, dots?: string) => (
  <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M0 10V-74M0-30l24-24M0-18l-22-22" stroke={trunk} strokeWidth="9" strokeLinecap="round" />
    <g fill={crown}><circle cx="-26" cy="-66" r="30" /><circle cx="28" cy="-72" r="32" /><circle cy="-102" r="34" /></g>
    {dots && <g fill={dots}><circle cx="-30" cy="-72" r="6" /><circle cx="-6" cy="-112" r="6" /><circle cx="18" cy="-88" r="6" /><circle cx="38" cy="-64" r="6" /><circle cx="-10" cy="-60" r="6" /></g>}
  </g>
)

/**
 * Paysages du mois, dans un cadre de 1200 × 375 calé en bas à droite.
 * Le nuage du montant couvre le haut à gauche : les détails vivent à droite de x = 880 ou sous y = 230.
 * Sur téléphone, l'astre toucherait le nuage, blanc lui aussi : il est masqué.
 */
const SEASONS: ((c: P) => ReactElement)[] = [
  // Hiver
  ({ a, d, bg }) => (
    <>
      <circle className="max-sm:hidden" cx="1112" cy="118" r="44" fill={W} />
      <path d="M-60 375 190 190 460 375ZM540 375 840 140l130 135 80-85 230 185Z" fill={a} />
      <path d="m190 190-64 48 30 12 30-20 32 24 41-17ZM840 140l-67 53 32 16 30-24 28 24 33-12ZM1050 190l-40 42 24 10 20-16 22 18 32-7Z" fill={W} />
      <path d="M0 344c240-6 430 8 620-20s380-64 580-22v73H0Z" fill={W} />
      <path d="M0 352c220-30 420 10 640-4s380-26 560 0v27H0Z" fill={d} />
      {fir(662, 320, 0.62, d)}{fir(720, 330, 0.85, d)}{fir(905, 318, 0.9, d)}{fir(962, 330, 1.2, d)}{fir(1160, 324, 1.05, d)}
      <path d="M1030 274h72v54h-72Z" fill={a} /><path d="m1018 280 48-42 48 42Z" fill={d} /><rect x="1055" y="290" width="22" height="22" fill={bg} />
      <g fill={W}><circle cx="600" cy="120" r="7" /><circle cx="690" cy="196" r="5" /><circle cx="930" cy="110" r="7" /><circle cx="1010" cy="146" r="5" /><circle cx="1176" cy="190" r="6" /><circle cx="470" cy="210" r="5" /></g>
    </>
  ),
  // Printemps
  ({ a, d, bg }) => (
    <>
      <circle className="max-sm:hidden" cx="1040" cy="136" r="52" fill={W} />
      <path d="M0 300c140-70 300-70 470 0s290-70 440-54 210 40 290-14v143H0Z" fill={a} />
      {tree(940, 278, 1, d, W, a)}{tree(1130, 268, 1.25, d, W, a)}{tree(690, 280, 0.62, d, W, a)}{tree(60, 288, 0.8, d, W, a)}
      <path d="M0 342c180-44 380-40 560-8s400-52 640-22v63H0Z" fill={d} />
      <path d="M620 366v-22M800 362v-24M1030 354v-24M1076 360v-20M860 368v-18" stroke={bg} strokeWidth="4" strokeLinecap="round" />
      <g fill={W}><circle cx="620" cy="340" r="7" /><circle cx="800" cy="334" r="7" /><circle cx="1030" cy="326" r="7" /><circle cx="1076" cy="336" r="7" /><circle cx="860" cy="346" r="7" /></g>
      <path d="M850 124q11-12 20 0 9-12 20 0M896 164q8-9 15 0 7-9 15 0" stroke={d} strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  // Été
  ({ a, d, bg }) => (
    <>
      <circle className="max-sm:hidden" cx="1096" cy="150" r="66" fill={W} />
      <path d="M0 250c50-18 100-18 150 0s100 18 150 0 100-18 150 0 100 18 150 0 100-18 150 0 100 18 150 0 100-18 150 0 100 18 150 0v125H0Z" fill={a} />
      <path d="M730 256v-60c18 14 28 34 30 60Z" fill={d} /><path d="M700 262h60c-5 14-12 18-30 18s-25-4-30-18Z" fill={W} />
      <path d="M886 262h134c-10 30-28 40-68 40s-56-10-66-40Z" fill={W} /><path d="M946 254V122c-42 32-62 70-66 132ZM960 254V150c32 22 50 58 54 104Z" fill={d} />
      <path d="M0 300c50-16 100-16 150 0s100 16 150 0 100-16 150 0 100 16 150 0 100-16 150 0 100 16 150 0 100-16 150 0 100 16 150 0v75H0Z" fill={d} />
      <path d="M640 346c24-10 44-10 68 0s44 10 68 0M1040 342c20-10 38-10 58 0s38 10 58 0M120 346c24-10 44-10 68 0s44 10 68 0" stroke={bg} strokeWidth="5" fill="none" strokeLinecap="round" />
    </>
  ),
  // Automne
  ({ a, d, bg }) => (
    <>
      <circle className="max-sm:hidden" cx="1030" cy="178" r="72" fill={W} />
      <path d="M0 290c160-60 330-54 500 0s300-66 440-44 180 26 260-20v149H0Z" fill={a} />
      {tree(930, 290, 1.05, d, a, bg)}{tree(1140, 286, 1.35, a, d, bg)}{tree(690, 288, 0.6, a, d)}{tree(80, 286, 0.8, a, d)}
      <path d="M0 346c200-40 400-36 580-10s400-40 620-16v55H0Z" fill={d} />
      <path d="M1010 344c4-26 26-36 48-32-2 24-22 38-48 32ZM760 358c0-20 16-30 34-28 0 20-14 32-34 28ZM610 364c0-16 12-24 28-22 0 16-12 26-28 22Z" fill={bg} />
      <path d="M856 150c0-20 16-30 34-28 0 20-14 32-34 28ZM1030 140c-18-6-24-22-16-38 18 6 24 24 16 38ZM800 214c-14-6-20-18-14-32 16 6 20 20 14 32Z" fill={d} />
    </>
  ),
]
/** De janvier à décembre. */
const MONTH_TINTS: Tint[] = ['rose', 'lilas', 'pistache', 'citron', 'rose', 'ciel', 'citron', 'orange', 'pistache', 'orange', 'citron', 'ciel']

/** La grande épingle du mois : un paysage de saison, avec la même règle de couleur que les autres. */
export function MonthArt({ month, level }: { month: string; level: number }) {
  const m = Number(month.slice(5))
  const c = TINTS[MONTH_TINTS[m - 1]]
  return (
    <Level level={level}>
      <svg viewBox="0 0 1200 375" preserveAspectRatio="xMaxYMax slice" className="absolute inset-0 size-full" aria-hidden="true">
        <rect width="1200" height="375" fill={c.bg} />
        {SEASONS[Math.floor((m % 12) / 3)](c)}
      </svg>
    </Level>
  )
}
