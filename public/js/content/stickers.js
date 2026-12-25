/**
 * Possum Print — Offline SVG Coloring Sticker Library
 *
 * 48 bold black-and-white thermal-friendly line-art stickers across 8 categories.
 * Every sticker uses viewBox="0 0 200 200", thick crisp #000000 outlines (6–8px),
 * and opaque #ffffff fills so stickers layer cleanly and print like real color-in
 * stickers on 384px / 203 dpi thermal paper.
 */

const wrapSvg = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" fill="none" stroke="#000000" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

const wrapIcon = (inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const STICKER_CATEGORIES = [
  {
    id: 'possums',
    label: 'Aussie Friends',
    emoji: '🐾',
    iconSvg: wrapIcon(
      `<circle cx="13" cy="14" r="6"/><circle cx="35" cy="14" r="6"/><ellipse cx="24" cy="27" rx="14" ry="12"/><circle cx="19" cy="25" r="1.8" fill="currentColor" stroke="none"/><circle cx="29" cy="25" r="1.8" fill="currentColor" stroke="none"/><polygon points="24,29 21.5,32 26.5,32" fill="currentColor" stroke="none"/><path d="M20 34 Q24 37 28 34"/>`
    ),
  },
  {
    id: 'dinos',
    label: 'Dinos',
    emoji: '🦕',
    iconSvg: wrapIcon(
      `<path d="M12 38 V26 C12 16 18 10 27 10 C34 10 38 14 38 19 C38 23 34 25 29 25 H26 V38"/><path d="M12 32 L6 34"/><path d="M18 38 H26"/><circle cx="31" cy="16" r="1.8" fill="currentColor" stroke="none"/><path d="M29 21 H36"/>`
    ),
  },
  {
    id: 'animals',
    label: 'Critters',
    emoji: '🐱',
    iconSvg: wrapIcon(
      `<path d="M12 20 L10 9 L20 15 C22.5 14.3 25.5 14.3 28 15 L38 9 L36 20 C38 23 39 26 39 29 C39 36 32.5 40 24 40 C15.5 40 9 36 9 29 C9 26 10 23 12 20 Z"/><circle cx="18.5" cy="26" r="1.8" fill="currentColor" stroke="none"/><circle cx="29.5" cy="26" r="1.8" fill="currentColor" stroke="none"/><path d="M21 31 Q24 34 27 31"/>`
    ),
  },
  {
    id: 'space',
    label: 'Space',
    emoji: '🚀',
    iconSvg: wrapIcon(
      `<path d="M24 6 C31 12 33 22 33 31 H15 C15 22 17 12 24 6 Z"/><circle cx="24" cy="20" r="4"/><path d="M15 26 L9 34 H15"/><path d="M33 26 L39 34 H33"/><path d="M19 35 L24 42 L29 35"/>`
    ),
  },
  {
    id: 'vehicles',
    label: 'Zoom!',
    emoji: '🚒',
    iconSvg: wrapIcon(
      `<path d="M8 29 V21 L14 14 H30 L36 21 V29 Z"/><circle cx="15" cy="31" r="5"/><circle cx="33" cy="31" r="5"/><path d="M20 31 H28"/><path d="M16 21 H32"/>`
    ),
  },
  {
    id: 'fantasy',
    label: 'Magic',
    emoji: '🦄',
    iconSvg: wrapIcon(
      `<path d="M24 7 L27.5 17.5 L38.5 18 L29.8 24.8 L32.8 35.5 L24 29.2 L15.2 35.5 L18.2 24.8 L9.5 18 L20.5 17.5 Z"/><path d="M8 40 L18 30"/>`
    ),
  },
  {
    id: 'monsters',
    label: 'Silly',
    emoji: '👾',
    iconSvg: wrapIcon(
      `<rect x="11" y="13" width="26" height="24" rx="9"/><circle cx="24" cy="23" r="5"/><circle cx="24" cy="23" r="2" fill="currentColor" stroke="none"/><path d="M17 31 Q24 35 31 31"/><path d="M17 13 L14 7"/><path d="M31 13 L34 7"/>`
    ),
  },
  {
    id: 'shapes',
    label: 'Fun',
    emoji: '⭐',
    iconSvg: wrapIcon(
      `<path d="M24 8 L28.5 17.5 L39 19 L31.5 26.2 L33.3 36.8 L24 31.8 L14.7 36.8 L16.5 26.2 L9 19 L19.5 17.5 Z"/>`
    ),
  },
];

export const STICKERS = [
  // =========================================================================
  // 1. AUSSIE FRIENDS (possums)
  // =========================================================================
  {
    id: 'possum-smile',
    name: 'Smiling Possum',
    category: 'possums',
    svg: wrapSvg(`
      <!-- Fluffy curled brushtail -->
      <path d="M138 148 C168 146 184 124 180 96 C176 74 156 66 144 80 C136 90 144 106 156 102 C164 100 164 114 156 122 C148 130 138 130 132 132" fill="#ffffff" stroke-width="7"/>
      <path d="M158 88 C166 94 170 106 164 120" stroke-width="4.5"/>
      <!-- Chubby sitting body -->
      <ellipse cx="96" cy="140" rx="44" ry="38" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="96" cy="144" rx="25" ry="24" fill="#ffffff" stroke-width="5"/>
      <!-- Little feet -->
      <ellipse cx="70" cy="174" rx="14" ry="9" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="122" cy="174" rx="14" ry="9" fill="#ffffff" stroke-width="6.5"/>
      <!-- Big round possum ears -->
      <ellipse cx="56" cy="48" rx="20" ry="25" transform="rotate(-22 56 48)" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="58" cy="51" rx="10" ry="14" transform="rotate(-22 58 51)" fill="#ffffff" stroke-width="4.5"/>
      <ellipse cx="136" cy="48" rx="20" ry="25" transform="rotate(22 136 48)" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="134" cy="51" rx="10" ry="14" transform="rotate(22 134 51)" fill="#ffffff" stroke-width="4.5"/>
      <!-- Head -->
      <path d="M46 84 C46 54 70 44 96 44 C122 44 146 54 146 84 C146 110 124 122 96 122 C68 122 46 110 46 84 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Head tuft -->
      <path d="M88 44 Q96 34 104 44" fill="#ffffff" stroke-width="6"/>
      <!-- Sparkly big eyes -->
      <circle cx="74" cy="80" r="9.5" fill="#000000" stroke="none"/>
      <circle cx="71" cy="76.5" r="3.2" fill="#ffffff" stroke="none"/>
      <circle cx="118" cy="80" r="9.5" fill="#000000" stroke="none"/>
      <circle cx="115" cy="76.5" r="3.2" fill="#ffffff" stroke="none"/>
      <!-- Cute triangle nose & smile -->
      <path d="M88 94 C88 90 104 90 104 94 C104 99 98 103 96 103 C94 103 88 99 88 94 Z" fill="#000000" stroke="none"/>
      <path d="M96 103 V108 M84 107 Q90 115 96 108 Q102 115 108 107" stroke-width="5"/>
      <!-- Whiskers -->
      <path d="M54 92 L34 88 M54 100 L34 104 M138 92 L158 88 M138 100 L158 104" stroke-width="4.5"/>
      <!-- Tucked paws on belly -->
      <path d="M68 128 C76 136 84 138 86 130" fill="#ffffff" stroke-width="6"/>
      <path d="M124 128 C116 136 108 138 106 130" fill="#ffffff" stroke-width="6"/>
    `),
  },
  {
    id: 'possum-branch',
    name: 'Hanging Possum',
    category: 'possums',
    svg: wrapSvg(`
      <!-- Gum branch across top -->
      <path d="M18 46 Q96 32 182 44" stroke-width="11"/>
      <path d="M18 46 Q96 32 182 44" stroke="#ffffff" stroke-width="3.5"/>
      <!-- Eucalyptus leaves -->
      <path d="M40 42 C24 56 24 76 40 82 C50 70 50 54 40 42 Z" fill="#ffffff" stroke-width="6"/>
      <path d="M40 46 L39 74" stroke-width="3.5"/>
      <path d="M158 41 C172 54 176 74 162 82 C150 70 148 54 158 41 Z" fill="#ffffff" stroke-width="6"/>
      <path d="M159 45 L162 73" stroke-width="3.5"/>
      <!-- Prehensile tail wrapped around branch -->
      <path d="M98 78 C98 54 114 44 114 34 C114 22 94 22 92 34 C90 46 104 54 104 42" stroke-width="8"/>
      <!-- Upside-down hanging body -->
      <ellipse cx="98" cy="100" rx="34" ry="28" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="98" cy="99" rx="19" ry="16" fill="#ffffff" stroke-width="4.5"/>
      <!-- Tiny tucked legs/paws -->
      <path d="M74 84 C68 74 78 68 84 78" fill="#ffffff" stroke-width="6"/>
      <path d="M122 84 C128 74 118 68 112 78" fill="#ffffff" stroke-width="6"/>
      <path d="M72 114 C64 122 72 130 82 124" fill="#ffffff" stroke-width="6"/>
      <path d="M124 114 C132 122 124 130 114 124" fill="#ffffff" stroke-width="6"/>
      <!-- Upside-down ears -->
      <ellipse cx="66" cy="168" rx="15" ry="18" transform="rotate(18 66 168)" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="130" cy="168" rx="15" ry="18" transform="rotate(-18 130 168)" fill="#ffffff" stroke-width="6.5"/>
      <!-- Upside-down head -->
      <ellipse cx="98" cy="146" rx="36" ry="30" fill="#ffffff" stroke-width="7"/>
      <!-- Cute upside-down face (chin toward top, eyes near bottom) -->
      <circle cx="83" cy="152" r="7" fill="#000000" stroke="none"/>
      <circle cx="81" cy="154" r="2.4" fill="#ffffff" stroke="none"/>
      <circle cx="113" cy="152" r="7" fill="#000000" stroke="none"/>
      <circle cx="111" cy="154" r="2.4" fill="#ffffff" stroke="none"/>
      <ellipse cx="98" cy="140" rx="6" ry="4.5" fill="#000000" stroke="none"/>
      <path d="M88 134 Q98 126 108 134" stroke-width="4.5"/>
      <!-- Whiskers -->
      <path d="M62 142 L48 140 M62 149 L48 152 M134 142 L148 140 M134 149 L148 152" stroke-width="4"/>
    `),
  },
  {
    id: 'koala',
    name: 'Cozy Koala',
    category: 'possums',
    svg: wrapSvg(`
      <!-- Little gum twig -->
      <path d="M148 176 L166 86" stroke-width="8"/>
      <path d="M161 110 C180 102 186 84 176 74 C162 82 156 96 161 110 Z" fill="#ffffff" stroke-width="5.5"/>
      <!-- Cuddly body -->
      <ellipse cx="96" cy="142" rx="44" ry="40" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="96" cy="146" rx="26" ry="25" fill="#ffffff" stroke-width="4.5"/>
      <!-- Hug arm reaching twig -->
      <path d="M128 128 C148 126 158 132 156 144 C154 154 136 154 126 148" fill="#ffffff" stroke-width="6.5"/>
      <path d="M62 134 C46 140 50 158 68 154" fill="#ffffff" stroke-width="6.5"/>
      <!-- Feet -->
      <ellipse cx="72" cy="176" rx="15" ry="10" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="122" cy="176" rx="15" ry="10" fill="#ffffff" stroke-width="6.5"/>
      <!-- Big fluffy koala ears -->
      <circle cx="44" cy="70" r="26" fill="#ffffff" stroke-width="7"/>
      <path d="M36 62 C30 68 32 78 40 82" stroke-width="5"/>
      <circle cx="148" cy="70" r="26" fill="#ffffff" stroke-width="7"/>
      <path d="M156 62 C162 68 160 78 152 82" stroke-width="5"/>
      <!-- Round koala head -->
      <ellipse cx="96" cy="84" rx="48" ry="42" fill="#ffffff" stroke-width="7"/>
      <!-- Iconic big dark oval koala nose -->
      <ellipse cx="96" cy="92" rx="12" ry="17" fill="#000000" stroke="none"/>
      <ellipse cx="92" cy="85" rx="3" ry="5" fill="#ffffff" stroke="none"/>
      <!-- Sweet eyes -->
      <circle cx="68" cy="82" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="66" cy="79.5" r="2.5" fill="#ffffff" stroke="none"/>
      <circle cx="124" cy="82" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="122" cy="79.5" r="2.5" fill="#ffffff" stroke="none"/>
      <!-- Gentle smile -->
      <path d="M84 111 Q96 120 108 111" stroke-width="5"/>
    `),
  },
  {
    id: 'kangaroo',
    name: 'Bouncing Kangaroo',
    category: 'possums',
    svg: wrapSvg(`
      <!-- Big bouncy tail -->
      <path d="M124 148 C158 154 182 142 184 122 C186 108 172 108 164 118 C154 130 138 134 124 132" fill="#ffffff" stroke-width="7"/>
      <!-- Tall kangaroo ears -->
      <ellipse cx="66" cy="36" rx="10" ry="22" transform="rotate(-18 66 36)" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="94" cy="34" rx="10" ry="22" transform="rotate(14 94 34)" fill="#ffffff" stroke-width="6.5"/>
      <!-- Body & neck -->
      <path d="M68 82 C60 104 54 134 66 158 C78 176 118 176 132 154 C142 136 130 104 110 88 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Head & friendly snout -->
      <path d="M40 68 C40 54 62 46 84 48 C102 50 112 62 110 76 C108 90 92 96 72 94 C54 92 40 82 40 68 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Eye, nose, smile -->
      <circle cx="76" cy="66" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="74" cy="64" r="2.2" fill="#ffffff" stroke="none"/>
      <ellipse cx="45" cy="66" rx="6" ry="5" fill="#000000" stroke="none"/>
      <path d="M46 78 Q58 86 70 80" stroke-width="5"/>
      <!-- Cute little front paw -->
      <path d="M64 106 C50 106 46 116 58 118" fill="#ffffff" stroke-width="6"/>
      <!-- Pouch & adorable baby joey! -->
      <path d="M74 132 Q96 144 116 130" stroke-width="5.5"/>
      <!-- Joey ears & head peeking out -->
      <ellipse cx="86" cy="108" rx="5" ry="10" transform="rotate(-12 86 108)" fill="#ffffff" stroke-width="5"/>
      <ellipse cx="102" cy="108" rx="5" ry="10" transform="rotate(12 102 108)" fill="#ffffff" stroke-width="5"/>
      <circle cx="94" cy="122" r="14" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="89" cy="120" r="2.8" fill="#000000" stroke="none"/>
      <circle cx="99" cy="120" r="2.8" fill="#000000" stroke="none"/>
      <path d="M90 127 Q94 131 98 127" stroke-width="3.5"/>
      <!-- Re-draw pouch rim over joey chin -->
      <path d="M74 132 Q95 144 116 130" stroke-width="6"/>
      <!-- Big hind feet -->
      <path d="M84 166 L62 178 H98 C104 178 106 168 98 166" fill="#ffffff" stroke-width="6.5"/>
      <path d="M116 162 L106 178 H144 C150 178 150 168 140 166" fill="#ffffff" stroke-width="6.5"/>
    `),
  },
  {
    id: 'wombat',
    name: 'Chubby Wombat',
    category: 'possums',
    svg: wrapSvg(`
      <!-- Small rounded ears -->
      <circle cx="52" cy="64" r="14" fill="#ffffff" stroke-width="7"/>
      <circle cx="98" cy="58" r="14" fill="#ffffff" stroke-width="7"/>
      <!-- Super chubby chunky wombat body -->
      <path d="M30 112 C28 74 56 54 106 56 C154 58 178 82 176 120 C174 150 154 164 114 164 C62 164 32 150 30 112 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Short stubby legs -->
      <path d="M46 146 V172 C46 178 68 178 68 172 V154" fill="#ffffff" stroke-width="7"/>
      <path d="M82 154 V174 C82 180 104 180 104 174 V156" fill="#ffffff" stroke-width="7"/>
      <path d="M134 150 V172 C134 178 156 178 156 172 V146" fill="#ffffff" stroke-width="7"/>
      <!-- Toe marks -->
      <path d="M54 175 V168 M60 175 V168 M90 177 V170 M96 177 V170 M142 175 V168 M148 175 V168" stroke-width="4"/>
      <!-- Cute fur tuft on back -->
      <path d="M126 66 Q134 74 144 68" stroke-width="4.5"/>
      <!-- Expressive wombat face -->
      <circle cx="52" cy="96" r="7" fill="#000000" stroke="none"/>
      <circle cx="50" cy="93.5" r="2.3" fill="#ffffff" stroke="none"/>
      <circle cx="92" cy="96" r="7" fill="#000000" stroke="none"/>
      <circle cx="90" cy="93.5" r="2.3" fill="#ffffff" stroke="none"/>
      <!-- Big blocky friendly nose -->
      <rect x="60" y="102" width="24" height="16" rx="7" fill="#000000" stroke="none"/>
      <ellipse cx="68" cy="107" rx="4" ry="2.2" fill="#ffffff" stroke="none"/>
      <!-- Happy smile -->
      <path d="M58 126 Q72 136 86 126" stroke-width="5.5"/>
      <!-- Rosy cheek lines -->
      <path d="M42 112 Q46 116 50 112 M94 112 Q98 116 102 112" stroke-width="4"/>
    `),
  },
  {
    id: 'kookaburra',
    name: 'Laughing Kookaburra',
    category: 'possums',
    svg: wrapSvg(`
      <!-- Perch branch -->
      <path d="M26 168 Q100 156 176 166" stroke-width="9"/>
      <!-- Banded tail feathers -->
      <path d="M58 134 L26 174 L56 178 L78 144 Z" fill="#ffffff" stroke-width="6.5"/>
      <path d="M44 152 L60 158 M36 164 L54 170" stroke-width="4.5"/>
      <!-- Open laughing stout beak -->
      <path d="M132 62 L182 54 L138 80 Z" fill="#ffffff" stroke-width="6.5"/>
      <path d="M136 78 L178 90 L132 94 Z" fill="#ffffff" stroke-width="6.5"/>
      <!-- Laugh sound arcs -->
      <path d="M174 34 Q182 40 176 48 M182 68 Q190 74 184 82" stroke-width="4.5"/>
      <!-- Chunky bird body & big fluffy head -->
      <path d="M64 106 C58 70 76 40 108 42 C134 44 146 64 142 88 C144 116 128 150 96 154 C72 156 58 134 64 106 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Fluffy crest on top of head -->
      <path d="M88 44 L80 30 L96 38 L104 26 L112 40" fill="#ffffff" stroke-width="6"/>
      <!-- Wing -->
      <path d="M68 106 C86 98 108 106 112 128 C102 142 78 142 66 130 C62 122 62 112 68 106 Z" fill="#ffffff" stroke-width="6"/>
      <path d="M76 120 Q92 122 102 116 M78 130 Q92 132 102 126" stroke-width="4.5"/>
      <!-- Iconic dark eye stripe & happy laughing eye -->
      <path d="M98 66 Q110 58 122 66" stroke-width="6"/>
      <path d="M82 76 Q92 78 98 76" stroke-width="4.5"/>
      <!-- Little perched feet -->
      <path d="M88 154 V166 M96 154 V166 M108 152 V164 M116 152 V164" stroke-width="5.5"/>
    `),
  },

  // =========================================================================
  // 2. DINOS (dinos)
  // =========================================================================
  {
    id: 't-rex',
    name: 'Happy T-Rex',
    category: 'dinos',
    svg: wrapSvg(`
      <!-- Dorsal back bumps -->
      <path d="M70 50 L60 40 L76 42 M62 72 L50 68 L62 82 M58 100 L44 100 L56 112" stroke-width="6"/>
      <!-- Chunky T-Rex silhouette -->
      <path d="M22 134 C40 132 54 118 62 94 C64 62 74 36 108 34 C144 32 168 48 168 72 C168 88 156 96 134 98 L120 98 C128 114 130 138 118 154 C104 170 72 172 52 158 C36 154 24 148 22 134 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Legs -->
      <path d="M74 156 V178 H96 C96 170 90 164 88 156" fill="#ffffff" stroke-width="7"/>
      <path d="M104 154 V178 H128 C128 170 122 164 118 152" fill="#ffffff" stroke-width="7"/>
      <!-- Belly stripes -->
      <path d="M106 116 H124 M104 130 H124 M100 144 H120" stroke-width="4.5"/>
      <!-- Tiny adorable stubby arm -->
      <path d="M122 110 L144 114 L140 124" stroke-width="6"/>
      <!-- Big happy toothy smile -->
      <path d="M120 82 Q144 86 164 78" stroke-width="5.5"/>
      <path d="M132 84 L137 94 L142 84 M148 82 L153 92 L158 80" fill="#ffffff" stroke-width="4.5"/>
      <!-- Nostril & cheerful eye -->
      <circle cx="152" cy="56" r="3" fill="#000000" stroke="none"/>
      <circle cx="114" cy="56" r="8" fill="#000000" stroke="none"/>
      <circle cx="111.5" cy="53.5" r="2.8" fill="#ffffff" stroke="none"/>
      <!-- Cute dino spots -->
      <circle cx="80" cy="112" r="6" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="70" cy="130" r="4.5" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'triceratops',
    name: 'Triceratops',
    category: 'dinos',
    svg: wrapSvg(`
      <!-- Body & tail -->
      <path d="M22 134 C36 130 48 116 58 98 C72 78 104 78 124 96 L124 148 C108 156 76 156 56 148 C40 148 28 144 22 134 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Sturdy 4 legs -->
      <rect x="58" y="142" width="22" height="34" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <rect x="96" y="144" width="22" height="32" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <!-- Scalloped neck frill -->
      <path d="M98 84 C92 58 106 40 124 44 C138 46 144 62 140 82 C136 96 126 112 112 114" fill="#ffffff" stroke-width="7"/>
      <circle cx="112" cy="60" r="4" fill="#000000" stroke="none"/>
      <circle cx="126" cy="56" r="4" fill="#000000" stroke="none"/>
      <circle cx="108" cy="76" r="4" fill="#000000" stroke="none"/>
      <!-- Head & snout -->
      <path d="M112 88 C126 76 158 84 176 106 C182 116 176 130 162 132 C142 136 120 132 110 120 Z" fill="#ffffff" stroke-width="7"/>
      <!-- 3 Iconic horns -->
      <path d="M132 82 L162 54 L146 88" fill="#ffffff" stroke-width="6"/>
      <path d="M122 86 L142 64 L132 90" fill="#ffffff" stroke-width="5.5"/>
      <path d="M164 98 L182 82 L174 108" fill="#ffffff" stroke-width="6"/>
      <!-- Happy eye & smile -->
      <circle cx="142" cy="104" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="140" cy="102" r="2.2" fill="#ffffff" stroke="none"/>
      <path d="M148 122 Q160 128 172 120" stroke-width="5"/>
      <!-- Cute back spots -->
      <circle cx="80" cy="110" r="6" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="64" cy="122" r="4.5" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'stegosaurus',
    name: 'Stegosaurus',
    category: 'dinos',
    svg: wrapSvg(`
      <!-- Iconic diamond back plates -->
      <polygon points="74,78 62,50 86,58 92,82" fill="#ffffff" stroke-width="6"/>
      <polygon points="96,74 100,40 120,56 116,80" fill="#ffffff" stroke-width="6"/>
      <polygon points="120,80 136,52 148,74 136,92" fill="#ffffff" stroke-width="6"/>
      <polygon points="52,98 36,78 58,78 68,96" fill="#ffffff" stroke-width="6"/>
      <!-- Tail spikes (thagomizer!) -->
      <path d="M26 124 L16 106 L34 116 M34 136 L16 130 L32 146" fill="#ffffff" stroke-width="5.5"/>
      <!-- Arched body, tail & cute head -->
      <path d="M24 136 C42 124 56 88 94 78 C126 70 148 94 162 110 C174 110 184 118 182 128 C180 138 166 142 152 138 C142 148 128 152 100 152 C74 152 54 148 24 136 Z" fill="#ffffff" stroke-width="7"/>
      <!-- 4 sturdy legs -->
      <rect x="64" y="144" width="22" height="32" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <rect x="112" y="144" width="22" height="32" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <!-- Cute smiling head details -->
      <circle cx="164" cy="120" r="5.5" fill="#000000" stroke="none"/>
      <circle cx="162.5" cy="118.5" r="1.8" fill="#ffffff" stroke="none"/>
      <path d="M164 132 Q172 136 179 131" stroke-width="4.5"/>
      <!-- Body spots -->
      <circle cx="94" cy="112" r="7" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="116" cy="122" r="5" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="74" cy="124" r="5" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'bronto',
    name: 'Long-Neck Bronto',
    category: 'dinos',
    svg: wrapSvg(`
      <!-- Sweeping body, long graceful neck & smiling head -->
      <path d="M24 152 C44 150 56 128 70 112 C86 96 112 96 122 108 C126 84 128 52 138 36 C148 22 174 24 178 40 C180 52 168 62 152 60 C146 78 148 112 146 134 C144 152 126 158 96 158 C66 158 42 162 24 152 Z" fill="#ffffff" stroke-width="7"/>
      <!-- 4 pillar legs -->
      <rect x="68" y="150" width="22" height="30" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <rect x="116" y="148" width="22" height="32" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <!-- Eye & big grin -->
      <circle cx="156" cy="39" r="5.5" fill="#000000" stroke="none"/>
      <circle cx="154.5" cy="37.5" r="1.8" fill="#ffffff" stroke="none"/>
      <path d="M156 50 Q166 56 176 48" stroke-width="4.5"/>
      <!-- Cute spots on back & neck -->
      <circle cx="96" cy="124" r="8" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="116" cy="134" r="5.5" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="136" cy="84" r="5" fill="#ffffff" stroke-width="4.5"/>
      <!-- Little leaf snack -->
      <path d="M178 68 C186 64 188 76 180 80 C172 78 172 70 178 68 Z" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'dino-egg',
    name: 'Cracking Dino Egg',
    category: 'dinos',
    svg: wrapSvg(`
      <!-- Cracked top eggshell cap floating slightly above -->
      <path d="M62 62 C68 30 84 18 100 18 C116 18 132 30 138 62 L120 52 L106 66 L90 50 L76 64 Z" fill="#ffffff" stroke-width="6.5"/>
      <!-- Cute baby dino peeking out! -->
      <path d="M70 112 C68 78 80 62 100 62 C120 62 132 78 130 112 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Tiny head spikes -->
      <path d="M90 62 L94 48 L102 60 L108 48 L112 62" fill="#ffffff" stroke-width="5.5"/>
      <!-- Big baby eyes & grin -->
      <circle cx="86" cy="84" r="7" fill="#000000" stroke="none"/>
      <circle cx="84" cy="81.5" r="2.4" fill="#ffffff" stroke="none"/>
      <circle cx="114" cy="84" r="7" fill="#000000" stroke="none"/>
      <circle cx="112" cy="81.5" r="2.4" fill="#ffffff" stroke="none"/>
      <path d="M90 97 Q100 106 110 97" stroke-width="5"/>
      <!-- Bottom cracked egg shell -->
      <path d="M50 106 L70 120 L86 102 L102 122 L118 102 L134 120 L150 106 C154 152 134 182 100 182 C66 182 46 152 50 106 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Tiny dino claws gripping rim -->
      <circle cx="72" cy="114" r="7" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="128" cy="114" r="7" fill="#ffffff" stroke-width="5.5"/>
      <!-- Eggshell spots -->
      <circle cx="74" cy="148" r="9" fill="#ffffff" stroke-width="5"/>
      <circle cx="122" cy="154" r="7" fill="#ffffff" stroke-width="5"/>
      <circle cx="100" cy="166" r="5" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'volcano',
    name: 'Mini Volcano',
    category: 'dinos',
    svg: wrapSvg(`
      <!-- Fluffy erupting smoke clouds -->
      <path d="M72 64 C54 64 46 48 58 38 C64 24 88 20 100 30 C114 20 138 24 142 38 C154 48 146 66 128 66 Z" fill="#ffffff" stroke-width="6.5"/>
      <!-- Flying lava sparks -->
      <circle cx="42" cy="68" r="5" fill="#ffffff" stroke-width="5"/>
      <circle cx="158" cy="68" r="5" fill="#ffffff" stroke-width="5"/>
      <path d="M100 72 V54" stroke-width="5"/>
      <!-- Volcano mountain cone -->
      <path d="M24 176 L72 78 H128 L176 176 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Drippy lava collar -->
      <path d="M72 78 H128 L138 102 C130 112 122 104 118 96 C112 114 102 116 96 100 C90 114 80 112 76 98 C70 108 62 106 62 98 Z" fill="#ffffff" stroke-width="6"/>
      <!-- Cheerful volcano face! -->
      <circle cx="84" cy="134" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="82" cy="132" r="2.2" fill="#ffffff" stroke="none"/>
      <circle cx="116" cy="134" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="114" cy="132" r="2.2" fill="#ffffff" stroke="none"/>
      <path d="M88 148 Q100 160 112 148" stroke-width="5.5"/>
      <!-- Rocky side lines -->
      <path d="M46 154 L58 148 M142 148 L154 154" stroke-width="4.5"/>
    `),
  },

  // =========================================================================
  // 3. CRITTERS (animals)
  // =========================================================================
  {
    id: 'cute-cat',
    name: 'Cute Cat',
    category: 'animals',
    svg: wrapSvg(`
      <!-- Curled kitty tail -->
      <path d="M138 158 C168 158 180 134 174 114 C168 98 150 100 150 114 C150 124 162 126 160 138 C158 148 146 148 136 146" fill="#ffffff" stroke-width="7"/>
      <!-- Sitting kitty body -->
      <path d="M60 118 C48 140 52 174 74 176 H126 C148 174 152 140 140 118 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Front legs & paws -->
      <path d="M82 144 V176 M118 144 V176 M100 156 V176" stroke-width="6"/>
      <!-- Head with pointy ears -->
      <path d="M54 72 L48 30 L80 48 C92 44 108 44 120 48 L152 30 L146 72 C154 84 156 100 146 112 C136 124 118 128 100 128 C82 128 64 124 54 112 C44 100 46 84 54 72 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Inner ear triangles -->
      <path d="M58 60 L56 44 L70 52" stroke-width="4.5"/>
      <path d="M142 60 L144 44 L130 52" stroke-width="4.5"/>
      <!-- Forehead tabby stripes -->
      <path d="M100 48 V60 M88 50 L91 59 M112 50 L109 59" stroke-width="5"/>
      <!-- Eyes, triangle nose & W-mouth -->
      <circle cx="78" cy="86" r="8" fill="#000000" stroke="none"/>
      <circle cx="75.5" cy="83.5" r="2.8" fill="#ffffff" stroke="none"/>
      <circle cx="122" cy="86" r="8" fill="#000000" stroke="none"/>
      <circle cx="119.5" cy="83.5" r="2.8" fill="#ffffff" stroke="none"/>
      <polygon points="100,102 93,94 107,94" fill="#000000" stroke="none"/>
      <path d="M100 102 V107 M88 107 Q94 114 100 107 Q106 114 112 107" stroke-width="5"/>
      <!-- Whiskers -->
      <path d="M52 94 L28 90 M52 103 L28 107 M148 94 L172 90 M148 103 L172 107" stroke-width="4.5"/>
    `),
  },
  {
    id: 'puppy',
    name: 'Wagging Puppy',
    category: 'animals',
    svg: wrapSvg(`
      <!-- Wagging tail + motion arcs -->
      <path d="M138 144 C162 138 174 120 168 106 C162 96 150 104 152 116 C152 126 144 132 134 134" fill="#ffffff" stroke-width="7"/>
      <path d="M178 104 Q184 114 178 124 M156 90 Q166 86 174 92" stroke-width="4.5"/>
      <!-- Sitting puppy body -->
      <path d="M62 120 C52 140 54 174 76 176 H124 C146 174 148 140 138 120 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Collar + round tag -->
      <path d="M70 120 Q100 132 130 120" stroke-width="7"/>
      <circle cx="100" cy="134" r="8" fill="#ffffff" stroke-width="5"/>
      <!-- Paws -->
      <path d="M84 150 V176 M116 150 V176 M100 158 V176" stroke-width="6"/>
      <!-- Floppy drooping ears -->
      <path d="M58 56 C34 62 28 96 42 114 C52 124 64 112 64 92" fill="#ffffff" stroke-width="7"/>
      <path d="M142 56 C166 62 172 96 158 114 C148 124 136 112 136 92" fill="#ffffff" stroke-width="7"/>
      <!-- Puppy head -->
      <ellipse cx="100" cy="80" rx="46" ry="42" fill="#ffffff" stroke-width="7"/>
      <!-- Cute eye patch -->
      <ellipse cx="78" cy="76" rx="16" ry="14" fill="#ffffff" stroke-width="4.5"/>
      <!-- Eyes -->
      <circle cx="78" cy="76" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="76" cy="73.5" r="2.5" fill="#ffffff" stroke="none"/>
      <circle cx="122" cy="76" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="120" cy="73.5" r="2.5" fill="#ffffff" stroke="none"/>
      <!-- Big nose, happy mouth & tongue! -->
      <ellipse cx="100" cy="92" rx="11" ry="8" fill="#000000" stroke="none"/>
      <ellipse cx="97" cy="89" rx="3" ry="1.8" fill="#ffffff" stroke="none"/>
      <path d="M86 104 Q93 111 100 104 Q107 111 114 104" stroke-width="5"/>
      <path d="M94 108 V116 C94 121 106 121 106 116 V108" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'bunny',
    name: 'Fluffy Bunny',
    category: 'animals',
    svg: wrapSvg(`
      <!-- Fluffy pom-pom tail -->
      <circle cx="146" cy="154" r="16" fill="#ffffff" stroke-width="6.5"/>
      <!-- Tall bunny ears (one perky, one cute bent!) -->
      <ellipse cx="78" cy="48" rx="13" ry="32" transform="rotate(-10 78 48)" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="79" cy="52" rx="5.5" ry="18" transform="rotate(-10 79 52)" fill="#ffffff" stroke-width="4"/>
      <path d="M112 72 C110 42 118 18 134 22 C148 26 154 46 146 66 C140 54 130 56 126 74 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Chubby sitting body -->
      <ellipse cx="98" cy="144" rx="40" ry="34" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="98" cy="148" rx="22" ry="20" fill="#ffffff" stroke-width="4.5"/>
      <!-- Feet -->
      <ellipse cx="74" cy="176" rx="16" ry="9" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="122" cy="176" rx="16" ry="9" fill="#ffffff" stroke-width="6.5"/>
      <!-- Round head with puffy cheeks -->
      <ellipse cx="98" cy="96" rx="44" ry="36" fill="#ffffff" stroke-width="7"/>
      <!-- Big adorable eyes -->
      <circle cx="80" cy="90" r="8" fill="#000000" stroke="none"/>
      <circle cx="77.5" cy="87.5" r="2.8" fill="#ffffff" stroke="none"/>
      <circle cx="116" cy="90" r="8" fill="#000000" stroke="none"/>
      <circle cx="113.5" cy="87.5" r="2.8" fill="#ffffff" stroke="none"/>
      <!-- Twitchy nose & smile -->
      <polygon points="98,105 92,98 104,98" fill="#000000" stroke="none"/>
      <path d="M98 105 V110 M88 110 Q93 116 98 110 Q103 116 108 110" stroke-width="4.5"/>
      <!-- Whiskers -->
      <path d="M56 100 L38 96 M56 108 L38 112 M140 100 L158 96 M140 108 L158 112" stroke-width="4"/>
    `),
  },
  {
    id: 'frog',
    name: 'Happy Frog',
    category: 'animals',
    svg: wrapSvg(`
      <!-- Lily pad base -->
      <path d="M22 158 C22 142 58 134 100 134 C142 134 178 142 178 158 C178 174 144 182 100 182 C70 182 44 177 32 169 L58 160 L26 164 C23 162 22 160 22 158 Z" fill="#ffffff" stroke-width="6.5"/>
      <!-- Frog hind legs -->
      <ellipse cx="56" cy="138" rx="22" ry="18" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="144" cy="138" rx="22" ry="18" fill="#ffffff" stroke-width="7"/>
      <!-- Chubby frog body -->
      <ellipse cx="100" cy="128" rx="44" ry="34" fill="#ffffff" stroke-width="7"/>
      <ellipse cx="100" cy="134" rx="28" ry="20" fill="#ffffff" stroke-width="4.5"/>
      <!-- Front legs -->
      <path d="M74 128 L66 158 M60 158 H74" stroke-width="6.5"/>
      <path d="M126 128 L134 158 M126 158 H140" stroke-width="6.5"/>
      <!-- Wide frog head -->
      <ellipse cx="100" cy="84" rx="50" ry="32" fill="#ffffff" stroke-width="7"/>
      <!-- Bulging big eyes on top -->
      <circle cx="68" cy="54" r="20" fill="#ffffff" stroke-width="7"/>
      <circle cx="68" cy="54" r="9" fill="#000000" stroke="none"/>
      <circle cx="65" cy="51" r="3" fill="#ffffff" stroke="none"/>
      <circle cx="132" cy="54" r="20" fill="#ffffff" stroke-width="7"/>
      <circle cx="132" cy="54" r="9" fill="#000000" stroke="none"/>
      <circle cx="129" cy="51" r="3" fill="#ffffff" stroke="none"/>
      <!-- Nostrils & huge happy grin -->
      <circle cx="92" cy="78" r="2.5" fill="#000000" stroke="none"/>
      <circle cx="108" cy="78" r="2.5" fill="#000000" stroke="none"/>
      <path d="M64 90 Q100 112 136 90" stroke-width="6"/>
    `),
  },
  {
    id: 'owl',
    name: 'Wide-Eyed Owl',
    category: 'animals',
    svg: wrapSvg(`
      <!-- Perch twig -->
      <path d="M24 170 H176" stroke-width="8"/>
      <!-- Folded side wings -->
      <path d="M48 92 C30 112 32 146 54 154 Z" fill="#ffffff" stroke-width="7"/>
      <path d="M152 92 C170 112 168 146 146 154 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Plump owl body + ear tufts -->
      <path d="M52 54 L44 26 L74 42 C90 36 110 36 126 42 L156 26 L148 54 C158 76 158 122 144 148 C132 164 116 168 100 168 C84 168 68 164 56 148 C42 122 42 76 52 54 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Huge double-ringed wise owl eyes -->
      <circle cx="76" cy="80" r="22" fill="#ffffff" stroke-width="6.5"/>
      <circle cx="76" cy="80" r="10" fill="#000000" stroke="none"/>
      <circle cx="73" cy="76.5" r="3.5" fill="#ffffff" stroke="none"/>
      <circle cx="124" cy="80" r="22" fill="#ffffff" stroke-width="6.5"/>
      <circle cx="124" cy="80" r="10" fill="#000000" stroke="none"/>
      <circle cx="121" cy="76.5" r="3.5" fill="#ffffff" stroke="none"/>
      <!-- Diamond beak -->
      <polygon points="100,88 90,100 100,112 110,100" fill="#ffffff" stroke-width="6"/>
      <!-- Scalloped belly feathers -->
      <path d="M74 128 Q82 136 90 128 M92 128 Q100 136 108 128 M110 128 Q118 136 126 128" stroke-width="4.5"/>
      <path d="M82 144 Q90 152 98 144 M102 144 Q110 152 118 144" stroke-width="4.5"/>
      <!-- Owl claws on branch -->
      <path d="M78 164 V174 M86 164 V174 M114 164 V174 M122 164 V174" stroke-width="5.5"/>
    `),
  },
  {
    id: 'octopus',
    name: 'Silly Octopus',
    category: 'animals',
    svg: wrapSvg(`
      <!-- 6 Swirly curled tentacles -->
      <path d="M58 112 C32 116 20 134 26 150 C32 162 48 158 46 146 C44 138 56 134 66 130" fill="#ffffff" stroke-width="6.5"/>
      <path d="M142 112 C168 116 180 134 174 150 C168 162 152 158 154 146 C156 138 144 134 134 130" fill="#ffffff" stroke-width="6.5"/>
      <path d="M70 124 C50 144 46 172 64 178 C78 182 86 166 76 158 C72 154 80 142 86 134" fill="#ffffff" stroke-width="6.5"/>
      <path d="M130 124 C150 144 154 172 136 178 C122 182 114 166 124 158 C128 154 120 142 114 134" fill="#ffffff" stroke-width="6.5"/>
      <path d="M88 128 C84 156 88 178 100 180 C112 178 116 156 112 128" fill="#ffffff" stroke-width="6.5"/>
      <!-- Big domed octopus head -->
      <path d="M46 84 C46 42 68 24 100 24 C132 24 154 42 154 84 C154 114 134 132 100 132 C66 132 46 114 46 84 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Cute spots on head -->
      <circle cx="72" cy="48" r="6" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="128" cy="52" r="8" fill="#ffffff" stroke-width="4.5"/>
      <!-- Goofy big eyes & big smile -->
      <circle cx="78" cy="84" r="9.5" fill="#000000" stroke="none"/>
      <circle cx="75" cy="80.5" r="3.2" fill="#ffffff" stroke="none"/>
      <circle cx="122" cy="84" r="9.5" fill="#000000" stroke="none"/>
      <circle cx="119" cy="80.5" r="3.2" fill="#ffffff" stroke="none"/>
      <path d="M84 104 Q100 118 116 104" stroke-width="5.5"/>
      <!-- Suction cup dots -->
      <circle cx="38" cy="144" r="3.2" fill="#000000" stroke="none"/>
      <circle cx="162" cy="144" r="3.2" fill="#000000" stroke="none"/>
      <circle cx="64" cy="166" r="3.2" fill="#000000" stroke="none"/>
      <circle cx="136" cy="166" r="3.2" fill="#000000" stroke="none"/>
    `),
  },

  // =========================================================================
  // 4. SPACE (space)
  // =========================================================================
  {
    id: 'rocket',
    name: 'Blastoff Rocket',
    category: 'space',
    svg: wrapSvg(`
      <!-- Flame exhaust plume -->
      <path d="M80 144 C72 162 84 176 100 184 C116 176 128 162 120 144 Z" fill="#ffffff" stroke-width="6.5"/>
      <path d="M90 146 C88 158 94 166 100 170 C106 166 112 158 110 146" stroke-width="4.5"/>
      <!-- Swept side fins -->
      <path d="M68 106 C44 114 34 136 38 154 L72 140 Z" fill="#ffffff" stroke-width="7"/>
      <path d="M132 106 C156 114 166 136 162 154 L128 140 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Main rocket body -->
      <path d="M100 18 C128 42 136 86 130 142 H70 C64 86 72 42 100 18 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Nose cone stripe & nozzle -->
      <path d="M77 56 Q100 64 123 56" stroke-width="6"/>
      <rect x="78" y="138" width="44" height="12" rx="4" fill="#ffffff" stroke-width="6"/>
      <!-- Round porthole window -->
      <circle cx="100" cy="96" r="20" fill="#ffffff" stroke-width="6.5"/>
      <circle cx="100" cy="96" r="11" fill="#ffffff" stroke-width="4.5"/>
      <!-- Little space stars -->
      <path d="M36 44 V58 M29 51 H43 M164 46 V60 M157 53 H171" stroke-width="4.5"/>
    `),
  },
  {
    id: 'saturn',
    name: 'Ringed Saturn',
    category: 'space',
    svg: wrapSvg(`
      <!-- Back arc of planet ring -->
      <path d="M46 112 C18 118 14 100 44 82 C76 64 138 56 166 64 C188 70 182 88 154 96" stroke-width="7"/>
      <!-- Main planet sphere -->
      <circle cx="100" cy="100" r="52" fill="#ffffff" stroke-width="7.5"/>
      <!-- Planet cloud stripes -->
      <path d="M56 76 Q100 66 142 74 M54 124 Q100 134 146 122" stroke-width="4.5"/>
      <!-- Cute smiling planet face -->
      <circle cx="82" cy="92" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="80" cy="90" r="2.2" fill="#ffffff" stroke="none"/>
      <circle cx="118" cy="92" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="116" cy="90" r="2.2" fill="#ffffff" stroke="none"/>
      <path d="M88 106 Q100 116 112 106" stroke-width="5"/>
      <!-- Front sweeping ring passing cleanly over planet -->
      <path d="M22 126 C18 138 62 134 114 118 C164 102 188 82 178 72 C174 68 164 70 156 72 C174 74 166 90 110 108 C56 126 24 126 34 112" fill="#ffffff" stroke-width="6.5"/>
      <!-- Tiny twinkle stars -->
      <path d="M38 40 V54 M31 47 H45 M156 144 V158 M149 151 H163" stroke-width="4.5"/>
    `),
  },
  {
    id: 'astronaut',
    name: 'Astronaut Helmet',
    category: 'space',
    svg: wrapSvg(`
      <!-- Mini antenna -->
      <path d="M100 32 V16" stroke-width="6"/>
      <circle cx="100" cy="16" r="6" fill="#ffffff" stroke-width="5.5"/>
      <!-- Side ear pods -->
      <rect x="24" y="76" width="18" height="44" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <rect x="158" y="76" width="18" height="44" rx="8" fill="#ffffff" stroke-width="6.5"/>
      <!-- Main helmet shell -->
      <circle cx="100" cy="98" r="64" fill="#ffffff" stroke-width="7.5"/>
      <!-- Ribbed neck collar -->
      <rect x="56" y="152" width="88" height="26" rx="10" fill="#ffffff" stroke-width="7"/>
      <path d="M78 152 V178 M100 152 V178 M122 152 V178" stroke-width="5"/>
      <!-- Big curved visor -->
      <rect x="52" y="60" width="96" height="72" rx="30" fill="#ffffff" stroke-width="6.5"/>
      <!-- Visor glare highlight -->
      <path d="M68 74 Q78 68 90 70" stroke-width="4.5"/>
      <!-- Happy astronaut smiling inside! -->
      <circle cx="82" cy="94" r="7" fill="#000000" stroke="none"/>
      <circle cx="80" cy="92" r="2.3" fill="#ffffff" stroke="none"/>
      <circle cx="118" cy="94" r="7" fill="#000000" stroke="none"/>
      <circle cx="116" cy="92" r="2.3" fill="#ffffff" stroke="none"/>
      <path d="M86 110 Q100 122 114 110" stroke-width="5.5"/>
    `),
  },
  {
    id: 'ufo',
    name: 'Classic UFO',
    category: 'space',
    svg: wrapSvg(`
      <!-- Tractor beam rays -->
      <path d="M76 122 L54 180 M124 122 L146 180 M100 124 V178" stroke-dasharray="10 10" stroke-width="5"/>
      <!-- Glass dome cockpit -->
      <path d="M58 84 C58 46 76 32 100 32 C124 32 142 46 142 84 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Cute waving alien silhouette inside dome -->
      <circle cx="100" cy="64" r="14" fill="#ffffff" stroke-width="5"/>
      <circle cx="95" cy="63" r="2.8" fill="#000000" stroke="none"/>
      <circle cx="105" cy="63" r="2.8" fill="#000000" stroke="none"/>
      <path d="M92 50 L88 42 M108 50 L112 42" stroke-width="4"/>
      <!-- Saucer disc -->
      <ellipse cx="100" cy="98" rx="78" ry="26" fill="#ffffff" stroke-width="7.5"/>
      <!-- Under-dome -->
      <path d="M66 118 Q100 132 134 118" fill="#ffffff" stroke-width="6.5"/>
      <!-- Rim lights -->
      <circle cx="48" cy="98" r="6" fill="#ffffff" stroke-width="5"/>
      <circle cx="74" cy="106" r="6" fill="#ffffff" stroke-width="5"/>
      <circle cx="100" cy="109" r="6" fill="#ffffff" stroke-width="5"/>
      <circle cx="126" cy="106" r="6" fill="#ffffff" stroke-width="5"/>
      <circle cx="152" cy="98" r="6" fill="#ffffff" stroke-width="5"/>
    `),
  },
  {
    id: 'alien',
    name: '3-Eye Alien',
    category: 'space',
    svg: wrapSvg(`
      <!-- Bobble antennae -->
      <path d="M72 48 L56 26 M128 48 L144 26" stroke-width="6.5"/>
      <circle cx="52" cy="24" r="8" fill="#ffffff" stroke-width="6"/>
      <circle cx="148" cy="24" r="8" fill="#ffffff" stroke-width="6"/>
      <!-- Waving arms -->
      <path d="M54 114 C32 106 24 90 34 80 C40 74 48 82 46 92" stroke-width="7"/>
      <path d="M146 114 C168 106 176 90 166 80 C160 74 152 82 154 92" stroke-width="7"/>
      <!-- Stubby feet -->
      <ellipse cx="78" cy="174" rx="16" ry="10" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="122" cy="174" rx="16" ry="10" fill="#ffffff" stroke-width="6.5"/>
      <!-- Cute pear-shaped alien body -->
      <path d="M50 86 C50 52 72 40 100 40 C128 40 150 52 150 86 C150 112 146 154 134 166 C122 174 78 174 66 166 C54 154 50 112 50 86 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Belt / tummy stripe -->
      <path d="M60 136 Q100 146 140 136" stroke-width="5.5"/>
      <circle cx="100" cy="141" r="7" fill="#ffffff" stroke-width="4.5"/>
      <!-- THREE joyful eyes! -->
      <circle cx="72" cy="84" r="11" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="72" cy="84" r="4.8" fill="#000000" stroke="none"/>
      <circle cx="100" cy="74" r="12" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="100" cy="74" r="5.2" fill="#000000" stroke="none"/>
      <circle cx="128" cy="84" r="11" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="128" cy="84" r="4.8" fill="#000000" stroke="none"/>
      <!-- Huge friendly grin -->
      <path d="M74 108 Q100 126 126 108" stroke-width="6"/>
    `),
  },
  {
    id: 'shooting-star',
    name: 'Shooting Star',
    category: 'space',
    svg: wrapSvg(`
      <!-- Swooshing comet speed trails -->
      <path d="M94 94 C66 108 40 132 22 162" stroke-width="6.5"/>
      <path d="M108 118 C82 132 58 152 44 176" stroke-width="6.5"/>
      <path d="M78 78 C54 90 34 106 20 128" stroke-width="5.5"/>
      <!-- Mini trailing sparkles -->
      <path d="M40 76 V90 M33 83 H47 M72 164 V178 M65 171 H79" stroke-width="4.5"/>
      <!-- Chunky 5-point smiling star -->
      <polygon points="124,26 138,62 178,66 148,92 156,132 124,112 92,132 100,92 70,66 110,62" fill="#ffffff" stroke-width="7"/>
      <!-- Happy star face -->
      <circle cx="112" cy="78" r="5.5" fill="#000000" stroke="none"/>
      <circle cx="110.5" cy="76.5" r="1.8" fill="#ffffff" stroke="none"/>
      <circle cx="136" cy="78" r="5.5" fill="#000000" stroke="none"/>
      <circle cx="134.5" cy="76.5" r="1.8" fill="#ffffff" stroke="none"/>
      <path d="M114 92 Q124 102 134 92" stroke-width="5"/>
    `),
  },

  // =========================================================================
  // 5. ZOOM! (vehicles)
  // =========================================================================
  {
    id: 'monster-truck',
    name: 'Monster Truck',
    category: 'vehicles',
    svg: wrapSvg(`
      <!-- Exhaust smoke puff -->
      <circle cx="34" cy="48" r="9" fill="#ffffff" stroke-width="5"/>
      <circle cx="50" cy="36" r="12" fill="#ffffff" stroke-width="5"/>
      <!-- Raised suspension struts -->
      <path d="M62 114 V136 M138 114 V136 M62 130 H138" stroke-width="7"/>
      <!-- Pickup truck body -->
      <path d="M28 84 H74 L86 52 H134 L148 80 H174 C178 80 180 86 180 94 V114 H28 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Exhaust stack -->
      <path d="M64 84 V58 L56 54" stroke-width="6.5"/>
      <!-- Window -->
      <polygon points="94,62 128,62 138,80 86,80" fill="#ffffff" stroke-width="5.5"/>
      <!-- Lightning bolt decal on side -->
      <polygon points="104,90 92,102 102,102 96,112 114,98 104,98" fill="#000000" stroke="none"/>
      <!-- Huge knobby monster wheels -->
      <circle cx="62" cy="146" r="32" fill="#ffffff" stroke-width="7.5"/>
      <circle cx="62" cy="146" r="14" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="62" cy="146" r="4.5" fill="#000000" stroke="none"/>
      <circle cx="142" cy="146" r="32" fill="#ffffff" stroke-width="7.5"/>
      <circle cx="142" cy="146" r="14" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="142" cy="146" r="4.5" fill="#000000" stroke="none"/>
      <!-- Tread notches -->
      <path d="M62 110 V116 M62 176 V182 M26 146 H32 M92 146 H98" stroke-width="5"/>
      <path d="M142 110 V116 M142 176 V182 M106 146 H112 M172 146 H178" stroke-width="5"/>
    `),
  },
  {
    id: 'fire-engine',
    name: 'Fire Engine',
    category: 'vehicles',
    svg: wrapSvg(`
      <!-- Roof siren & flash rays -->
      <path d="M144 62 C144 50 160 50 160 62 Z" fill="#ffffff" stroke-width="5.5"/>
      <path d="M152 44 V34 M136 48 L128 40 M168 48 L176 40" stroke-width="4.5"/>
      <!-- Ladder on top -->
      <path d="M30 56 L128 46 M32 68 L130 58" stroke-width="5.5"/>
      <path d="M46 55 L48 66 M68 53 L70 64 M90 50 L92 61 M112 48 L114 59" stroke-width="4.5"/>
      <!-- Main fire truck body -->
      <path d="M24 72 H122 V64 H164 L178 96 V142 H24 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Cab windshield -->
      <polygon points="134,74 158,74 168,98 134,98" fill="#ffffff" stroke-width="5.5"/>
      <!-- Hose compartment panels -->
      <rect x="38" y="88" width="36" height="32" rx="4" fill="#ffffff" stroke-width="5"/>
      <rect x="82" y="88" width="32" height="32" rx="4" fill="#ffffff" stroke-width="5"/>
      <path d="M44 104 H68 M88 104 H108" stroke-width="4.5"/>
      <!-- Headlight & bumper -->
      <rect x="170" y="114" width="12" height="14" rx="4" fill="#ffffff" stroke-width="5"/>
      <!-- Wheels -->
      <circle cx="60" cy="148" r="22" fill="#ffffff" stroke-width="7"/>
      <circle cx="60" cy="148" r="9" fill="#ffffff" stroke-width="5"/>
      <circle cx="144" cy="148" r="22" fill="#ffffff" stroke-width="7"/>
      <circle cx="144" cy="148" r="9" fill="#ffffff" stroke-width="5"/>
    `),
  },
  {
    id: 'train',
    name: 'Choo-Choo Train',
    category: 'vehicles',
    svg: wrapSvg(`
      <!-- Fluffy steam clouds -->
      <circle cx="136" cy="40" r="14" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="110" cy="30" r="17" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="82" cy="36" r="11" fill="#ffffff" stroke-width="5"/>
      <!-- Flared smokestack -->
      <polygon points="132,60 158,60 152,92 138,92" fill="#ffffff" stroke-width="6.5"/>
      <!-- Engine cab & boiler -->
      <rect x="32" y="64" width="60" height="80" rx="6" fill="#ffffff" stroke-width="7"/>
      <path d="M24 64 H100" stroke-width="8"/>
      <rect x="92" y="88" width="74" height="56" rx="10" fill="#ffffff" stroke-width="7"/>
      <!-- Cab window -->
      <rect x="46" y="78" width="32" height="28" rx="4" fill="#ffffff" stroke-width="5.5"/>
      <!-- Cowcatcher grill at front -->
      <polygon points="164,124 186,154 164,154" fill="#ffffff" stroke-width="6"/>
      <!-- Boiler stripes -->
      <path d="M116 88 V144 M142 88 V144" stroke-width="5"/>
      <!-- Big rear drive wheel & front wheels -->
      <circle cx="64" cy="152" r="24" fill="#ffffff" stroke-width="7"/>
      <circle cx="64" cy="152" r="9" fill="#ffffff" stroke-width="5"/>
      <circle cx="116" cy="158" r="17" fill="#ffffff" stroke-width="7"/>
      <circle cx="152" cy="158" r="17" fill="#ffffff" stroke-width="7"/>
      <!-- Connecting rod -->
      <path d="M64 152 L152 158" stroke-width="5.5"/>
    `),
  },
  {
    id: 'plane',
    name: 'Propeller Plane',
    category: 'vehicles',
    svg: wrapSvg(`
      <!-- Tail fin -->
      <path d="M36 94 L24 54 H50 L62 88" fill="#ffffff" stroke-width="7"/>
      <!-- Top wing -->
      <path d="M84 86 L64 46 H102 L124 84" fill="#ffffff" stroke-width="7"/>
      <!-- Chubby fuselage -->
      <path d="M30 100 C30 88 54 80 108 80 C148 80 168 92 168 106 C168 122 148 132 108 132 C56 132 30 116 30 100 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Lower wing -->
      <path d="M90 118 L72 156 H106 L124 120" fill="#ffffff" stroke-width="7"/>
      <!-- Cockpit & cute smiling nose -->
      <path d="M96 80 C102 64 126 64 134 80 Z" fill="#ffffff" stroke-width="6"/>
      <circle cx="144" cy="98" r="5" fill="#000000" stroke="none"/>
      <path d="M138 112 Q150 118 160 110" stroke-width="4.5"/>
      <!-- Spinning front propeller -->
      <ellipse cx="174" cy="106" rx="7" ry="34" fill="#ffffff" stroke-width="6"/>
      <circle cx="172" cy="106" r="7" fill="#ffffff" stroke-width="5.5"/>
      <!-- Tiny wheel -->
      <path d="M126 132 V146" stroke-width="5.5"/>
      <circle cx="126" cy="152" r="8" fill="#ffffff" stroke-width="5.5"/>
    `),
  },
  {
    id: 'submarine',
    name: 'Submarine',
    category: 'vehicles',
    svg: wrapSvg(`
      <!-- Rising water bubbles -->
      <circle cx="152" cy="40" r="8" fill="#ffffff" stroke-width="5"/>
      <circle cx="168" cy="58" r="5.5" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="44" cy="52" r="6" fill="#ffffff" stroke-width="4.5"/>
      <!-- Periscope -->
      <path d="M100 66 V34 H122" stroke-width="7"/>
      <rect x="116" y="26" width="12" height="16" rx="4" fill="#ffffff" stroke-width="5.5"/>
      <!-- Conning tower -->
      <path d="M74 90 V66 C74 60 84 58 100 58 C116 58 126 60 126 66 V90 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Rear propeller -->
      <path d="M36 122 H22" stroke-width="6"/>
      <ellipse cx="22" cy="122" rx="7" ry="20" fill="#ffffff" stroke-width="5.5"/>
      <!-- Plump submarine hull -->
      <ellipse cx="106" cy="122" rx="70" ry="38" fill="#ffffff" stroke-width="7.5"/>
      <!-- 3 round porthole windows -->
      <circle cx="72" cy="122" r="13" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="106" cy="122" r="13" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="140" cy="122" r="13" fill="#ffffff" stroke-width="5.5"/>
      <!-- Gentle wave underneath -->
      <path d="M32 174 Q56 164 80 174 T128 174 T174 174" stroke-width="5.5"/>
    `),
  },
  {
    id: 'sailboat',
    name: 'Sailboat',
    category: 'vehicles',
    svg: wrapSvg(`
      <!-- Fluttering flag at mast peak -->
      <polygon points="100,20 134,30 100,40" fill="#ffffff" stroke-width="5.5"/>
      <!-- Mast -->
      <path d="M100 20 V132" stroke-width="7"/>
      <!-- Big main sail (right) -->
      <path d="M106 44 C146 68 164 100 164 124 H106 Z" fill="#ffffff" stroke-width="7"/>
      <path d="M108 94 H156" stroke-width="4.5"/>
      <!-- Front jib sail (left) -->
      <path d="M94 52 C64 78 44 104 40 124 H94 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Boat hull -->
      <path d="M28 132 H172 L152 166 H48 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Portholes on hull -->
      <circle cx="78" cy="149" r="6" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="104" cy="149" r="6" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="130" cy="149" r="6" fill="#ffffff" stroke-width="4.5"/>
      <!-- Wavy ocean lines -->
      <path d="M20 174 Q42 164 64 174 T108 174 T152 174 T182 174" stroke-width="6"/>
    `),
  },

  // =========================================================================
  // 6. MAGIC (fantasy)
  // =========================================================================
  {
    id: 'unicorn',
    name: 'Cute Unicorn',
    category: 'fantasy',
    svg: wrapSvg(`
      <!-- Flowing rainbow-style wavy mane -->
      <path d="M74 62 C44 64 30 88 38 114 C44 130 34 146 46 164 C60 172 78 164 82 146" fill="#ffffff" stroke-width="7"/>
      <path d="M46 98 Q60 94 70 104 M44 124 Q60 120 72 130" stroke-width="4.5"/>
      <!-- Spiral magical horn -->
      <polygon points="104,58 136,16 124,68" fill="#ffffff" stroke-width="6.5"/>
      <path d="M112 46 L128 50 M120 34 L131 38" stroke-width="4.5"/>
      <!-- Cute upright ear -->
      <path d="M84 56 L78 28 L104 46" fill="#ffffff" stroke-width="6.5"/>
      <!-- Unicorn head & graceful neck -->
      <path d="M68 176 C68 142 74 118 76 92 C76 62 94 48 118 52 C142 56 154 74 166 94 C174 106 166 126 150 128 C134 130 122 122 118 118 C118 138 124 156 130 176 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Forehead hair swoosh -->
      <path d="M98 54 C104 70 92 80 78 78" fill="#ffffff" stroke-width="6"/>
      <!-- Cute happy eye with lashes -->
      <circle cx="116" cy="84" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="114" cy="81.5" r="2.5" fill="#ffffff" stroke="none"/>
      <path d="M106 76 L100 72 M112 72 L109 66" stroke-width="4"/>
      <!-- Nostril & smile -->
      <circle cx="152" cy="100" r="3" fill="#000000" stroke="none"/>
      <path d="M140 116 Q152 122 162 114" stroke-width="5"/>
      <!-- Tiny magic sparkles -->
      <path d="M162 42 V56 M155 49 H169 M40 46 V58 M34 52 H46" stroke-width="4.5"/>
    `),
  },
  {
    id: 'baby-dragon',
    name: 'Baby Dragon',
    category: 'fantasy',
    svg: wrapSvg(`
      <!-- Cute scalloped bat wings -->
      <path d="M68 106 C38 84 22 96 28 124 C38 118 46 128 52 134 C58 126 64 128 70 132 Z" fill="#ffffff" stroke-width="6.5"/>
      <path d="M132 106 C162 84 178 96 172 124 C162 118 154 128 148 134 C142 126 136 128 130 132 Z" fill="#ffffff" stroke-width="6.5"/>
      <!-- Spade-tipped tail -->
      <path d="M134 152 C158 158 172 146 176 136" stroke-width="7"/>
      <polygon points="178,124 186,144 166,142" fill="#ffffff" stroke-width="5.5"/>
      <!-- Plump sitting dragon body -->
      <ellipse cx="100" cy="138" rx="38" ry="36" fill="#ffffff" stroke-width="7"/>
      <!-- Ridged belly -->
      <ellipse cx="100" cy="142" rx="22" ry="24" fill="#ffffff" stroke-width="5"/>
      <path d="M84 132 H116 M82 144 H118 M86 156 H114" stroke-width="4"/>
      <!-- Feet -->
      <ellipse cx="74" cy="174" rx="15" ry="9" fill="#ffffff" stroke-width="6.5"/>
      <ellipse cx="126" cy="174" rx="15" ry="9" fill="#ffffff" stroke-width="6.5"/>
      <!-- Cute dragon horns & ears -->
      <path d="M74 48 L64 26 L88 42" fill="#ffffff" stroke-width="6"/>
      <path d="M126 48 L136 26 L112 42" fill="#ffffff" stroke-width="6"/>
      <!-- Head -->
      <ellipse cx="100" cy="76" rx="40" ry="34" fill="#ffffff" stroke-width="7"/>
      <!-- Big sparkly eyes -->
      <circle cx="84" cy="72" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="82" cy="69.5" r="2.5" fill="#ffffff" stroke="none"/>
      <circle cx="116" cy="72" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="114" cy="69.5" r="2.5" fill="#ffffff" stroke="none"/>
      <!-- Cute nostrils & happy smile -->
      <circle cx="93" cy="86" r="2.5" fill="#000000" stroke="none"/>
      <circle cx="107" cy="86" r="2.5" fill="#000000" stroke="none"/>
      <path d="M86 95 Q100 106 114 95" stroke-width="5"/>
    `),
  },
  {
    id: 'castle',
    name: 'Fairy Castle',
    category: 'fantasy',
    svg: wrapSvg(`
      <!-- Flags -->
      <path d="M100 32 V16 M48 64 V50 M152 64 V50" stroke-width="5.5"/>
      <polygon points="100,16 122,22 100,28" fill="#ffffff" stroke-width="4.5"/>
      <polygon points="48,50 66,55 48,60" fill="#ffffff" stroke-width="4.5"/>
      <polygon points="152,50 170,55 152,60" fill="#ffffff" stroke-width="4.5"/>
      <!-- Central tall tower -->
      <rect x="78" y="68" width="44" height="58" fill="#ffffff" stroke-width="6.5"/>
      <polygon points="72,68 100,28 128,68" fill="#ffffff" stroke-width="6.5"/>
      <!-- Main wall + battlements -->
      <path d="M32 104 H58 V116 H74 V104 H92 V116 H108 V104 H126 V116 H142 V104 H168 V178 H32 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Side towers -->
      <rect x="30" y="90" width="36" height="88" fill="#ffffff" stroke-width="7"/>
      <polygon points="24,90 48,60 72,90" fill="#ffffff" stroke-width="6.5"/>
      <rect x="134" y="90" width="36" height="88" fill="#ffffff" stroke-width="7"/>
      <polygon points="128,90 152,60 176,90" fill="#ffffff" stroke-width="6.5"/>
      <!-- Arched wooden gate -->
      <path d="M82 178 V146 C82 134 118 134 118 146 V178 Z" fill="#ffffff" stroke-width="6.5"/>
      <path d="M100 137 V178 M84 158 H116" stroke-width="4.5"/>
      <!-- Tower windows -->
      <path d="M42 126 V114 C42 108 54 108 54 114 V126 Z" fill="#ffffff" stroke-width="5"/>
      <path d="M146 126 V114 C146 108 158 108 158 114 V126 Z" fill="#ffffff" stroke-width="5"/>
      <path d="M94 98 V86 C94 80 106 80 106 86 V98 Z" fill="#ffffff" stroke-width="5"/>
    `),
  },
  {
    id: 'rainbow',
    name: 'Rainbow & Clouds',
    category: 'fantasy',
    svg: wrapSvg(`
      <!-- Chunky rainbow bands -->
      <path d="M36 134 A64 64 0 0 1 164 134" fill="#ffffff" stroke-width="7.5"/>
      <path d="M52 134 A48 48 0 0 1 148 134" fill="#ffffff" stroke-width="6.5"/>
      <path d="M68 134 A32 32 0 0 1 132 134" fill="#ffffff" stroke-width="6.5"/>
      <path d="M84 134 A16 16 0 0 1 116 134" fill="#ffffff" stroke-width="6"/>
      <!-- Left fluffy cloud -->
      <path d="M24 156 C16 156 14 140 24 136 C24 122 42 116 54 124 C66 118 82 126 82 140 C90 144 88 158 76 158 H28 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Right fluffy cloud -->
      <path d="M120 158 C110 158 110 144 118 140 C118 126 134 118 146 124 C158 116 176 122 176 136 C186 140 184 156 174 156 H124 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Cute faces on both clouds! -->
      <circle cx="44" cy="142" r="3" fill="#000000" stroke="none"/>
      <circle cx="60" cy="142" r="3" fill="#000000" stroke="none"/>
      <path d="M47 148 Q52 153 57 148" stroke-width="3.8"/>
      <circle cx="140" cy="142" r="3" fill="#000000" stroke="none"/>
      <circle cx="156" cy="142" r="3" fill="#000000" stroke="none"/>
      <path d="M143 148 Q148 153 153 148" stroke-width="3.8"/>
      <!-- Sparkles above rainbow -->
      <path d="M100 32 V46 M93 39 H107 M44 54 V66 M38 60 H50 M156 54 V66 M150 60 H162" stroke-width="4.5"/>
    `),
  },
  {
    id: 'wand',
    name: 'Sparkle Wand',
    category: 'fantasy',
    svg: wrapSvg(`
      <!-- Diagonal wand handle -->
      <path d="M36 174 L112 98 L102 88 L26 164 C22 168 32 178 36 174 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Ribbon bow near star -->
      <path d="M98 102 C82 96 76 112 92 116 M102 106 C96 122 112 128 116 112" fill="#ffffff" stroke-width="5.5"/>
      <!-- Big bold 5-point magic star -->
      <polygon points="128,24 140,56 174,60 148,82 156,116 128,98 100,116 108,82 82,60 116,56" fill="#ffffff" stroke-width="7"/>
      <!-- Inner star outline -->
      <polygon points="128,46 134,64 152,66 138,78 142,96 128,86 114,96 118,78 104,66 122,64" fill="#ffffff" stroke-width="4.5"/>
      <!-- Magic sparkle bursts -->
      <path d="M58 46 V68 M47 57 H69" stroke-width="5"/>
      <path d="M168 128 V148 M158 138 H178" stroke-width="5"/>
      <circle cx="58" cy="100" r="5" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="172" cy="34" r="5" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="96" cy="158" r="5" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'crown',
    name: 'Royal Crown',
    category: 'fantasy',
    svg: wrapSvg(`
      <!-- Shine sparkles above crown -->
      <path d="M100 22 V36 M62 34 L68 46 M138 34 L132 46" stroke-width="5"/>
      <!-- Chunky 5-peak crown body -->
      <path d="M28 148 L22 72 L60 106 L82 54 L100 96 L118 54 L140 106 L178 72 L172 148 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Peak orbs -->
      <circle cx="22" cy="68" r="9" fill="#ffffff" stroke-width="6"/>
      <circle cx="82" cy="50" r="10" fill="#ffffff" stroke-width="6"/>
      <circle cx="118" cy="50" r="10" fill="#ffffff" stroke-width="6"/>
      <circle cx="178" cy="68" r="9" fill="#ffffff" stroke-width="6"/>
      <!-- Bold base band -->
      <rect x="26" y="140" width="148" height="28" rx="8" fill="#ffffff" stroke-width="7"/>
      <!-- Jewels on band -->
      <polygon points="100,145 109,154 100,163 91,154" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="56" cy="154" r="7" fill="#ffffff" stroke-width="4.5"/>
      <circle cx="144" cy="154" r="7" fill="#ffffff" stroke-width="4.5"/>
    `),
  },

  // =========================================================================
  // 7. SILLY (monsters)
  // =========================================================================
  {
    id: 'monster-1eye',
    name: '1-Eye Monster',
    category: 'monsters',
    svg: wrapSvg(`
      <!-- Curved horns -->
      <path d="M62 56 C46 36 56 22 68 30 C74 34 74 44 78 48" fill="#ffffff" stroke-width="6.5"/>
      <path d="M138 56 C154 36 144 22 132 30 C126 34 126 44 122 48" fill="#ffffff" stroke-width="6.5"/>
      <!-- Silly waving arms -->
      <path d="M46 112 C24 104 20 86 30 78" stroke-width="7"/>
      <path d="M154 112 C176 104 180 86 170 78" stroke-width="7"/>
      <!-- Clawed feet -->
      <path d="M68 158 V176 H52 M68 176 H82 M132 158 V176 H118 M132 176 H148" stroke-width="7"/>
      <!-- Fuzzy monster body -->
      <path d="M52 72 L44 62 L58 58 L64 46 L78 52 L92 40 L100 50 L108 40 L122 52 L136 46 L142 58 L156 62 L148 72 C158 94 158 134 144 152 C132 166 68 166 56 152 C42 134 42 94 52 72 Z" fill="#ffffff" stroke-width="7"/>
      <!-- ONE HUGE expressive eyeball! -->
      <circle cx="100" cy="90" r="26" fill="#ffffff" stroke-width="7"/>
      <circle cx="100" cy="90" r="12" fill="#000000" stroke="none"/>
      <circle cx="96" cy="85" r="4" fill="#ffffff" stroke="none"/>
      <!-- Goofy wide grin with 2 pointy fangs -->
      <path d="M68 128 Q100 150 132 128" stroke-width="6.5"/>
      <polygon points="82,134 88,120 94,136" fill="#ffffff" stroke-width="4.5"/>
      <polygon points="106,136 112,120 118,134" fill="#ffffff" stroke-width="4.5"/>
    `),
  },
  {
    id: 'robot',
    name: 'Friendly Robot',
    category: 'monsters',
    svg: wrapSvg(`
      <!-- Antenna -->
      <path d="M100 42 V24" stroke-width="6.5"/>
      <circle cx="100" cy="20" r="8" fill="#ffffff" stroke-width="6"/>
      <!-- Robot arms with pincers -->
      <path d="M54 114 H30 V132 M22 140 C22 130 38 130 38 140" stroke-width="6.5"/>
      <path d="M146 114 H170 V132 M162 140 C162 130 178 130 178 140" stroke-width="6.5"/>
      <!-- Boxy legs -->
      <rect x="68" y="152" width="22" height="28" rx="5" fill="#ffffff" stroke-width="6.5"/>
      <rect x="110" y="152" width="22" height="28" rx="5" fill="#ffffff" stroke-width="6.5"/>
      <!-- Square torso -->
      <rect x="54" y="100" width="92" height="58" rx="12" fill="#ffffff" stroke-width="7"/>
      <!-- Chest panel with heart & dials -->
      <rect x="70" y="114" width="60" height="30" rx="6" fill="#ffffff" stroke-width="5"/>
      <circle cx="84" cy="129" r="5" fill="#000000" stroke="none"/>
      <circle cx="100" cy="129" r="5" fill="#ffffff" stroke-width="4"/>
      <circle cx="116" cy="129" r="5" fill="#000000" stroke="none"/>
      <!-- Side ear bolts -->
      <rect x="40" y="60" width="12" height="22" rx="4" fill="#ffffff" stroke-width="5.5"/>
      <rect x="148" y="60" width="12" height="22" rx="4" fill="#ffffff" stroke-width="5.5"/>
      <!-- Boxy retro robot head -->
      <rect x="52" y="42" width="96" height="58" rx="14" fill="#ffffff" stroke-width="7"/>
      <!-- Dial eyes & grid smile -->
      <circle cx="78" cy="66" r="9" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="78" cy="66" r="3.5" fill="#000000" stroke="none"/>
      <circle cx="122" cy="66" r="9" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="122" cy="66" r="3.5" fill="#000000" stroke="none"/>
      <rect x="76" y="82" width="48" height="10" rx="5" fill="#ffffff" stroke-width="4.5"/>
      <path d="M92 82 V92 M108 82 V92" stroke-width="4"/>
    `),
  },
  {
    id: 'ghost',
    name: 'Happy Ghost',
    category: 'monsters',
    svg: wrapSvg(`
      <!-- Floating sparkles -->
      <path d="M36 42 V56 M29 49 H43 M164 46 V60 M157 53 H171" stroke-width="4.5"/>
      <!-- Outstretched cute arms -->
      <path d="M52 104 C32 96 24 114 42 124" fill="#ffffff" stroke-width="7"/>
      <path d="M148 104 C168 96 176 114 158 124" fill="#ffffff" stroke-width="7"/>
      <!-- Classic scalloped floating ghost sheet -->
      <path d="M48 94 C48 44 68 24 100 24 C132 24 152 44 152 94 V166 C144 176 130 176 124 162 C116 176 106 176 100 162 C94 176 84 176 76 162 C70 176 56 176 48 166 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Big joyful eyes -->
      <ellipse cx="80" cy="84" rx="9" ry="12" fill="#000000" stroke="none"/>
      <circle cx="77" cy="79" r="3.2" fill="#ffffff" stroke="none"/>
      <ellipse cx="120" cy="84" rx="9" ry="12" fill="#000000" stroke="none"/>
      <circle cx="117" cy="79" r="3.2" fill="#ffffff" stroke="none"/>
      <!-- Cheerful open smile -->
      <path d="M84 108 Q100 128 116 108 Z" fill="#ffffff" stroke-width="6"/>
    `),
  },
  {
    id: 'cactus',
    name: 'Smiling Cactus',
    category: 'monsters',
    svg: wrapSvg(`
      <!-- Cactus arms -->
      <path d="M74 108 H52 C42 108 38 100 38 88 V76 C38 66 56 66 56 76 V88 H74" fill="#ffffff" stroke-width="7"/>
      <path d="M126 98 H148 C158 98 162 90 162 78 V64 C162 54 144 54 144 64 V78 H126" fill="#ffffff" stroke-width="7"/>
      <!-- Main saguaro cactus body -->
      <path d="M72 134 V66 C72 44 128 44 128 66 V134 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Cute daisy flower blooming on top -->
      <circle cx="100" cy="36" r="8" fill="#ffffff" stroke-width="5"/>
      <circle cx="88" cy="40" r="7" fill="#ffffff" stroke-width="5"/>
      <circle cx="112" cy="40" r="7" fill="#ffffff" stroke-width="5"/>
      <circle cx="100" cy="42" r="5" fill="#000000" stroke="none"/>
      <!-- Clay pot -->
      <rect x="54" y="128" width="92" height="18" rx="5" fill="#ffffff" stroke-width="7"/>
      <polygon points="62,146 138,146 128,180 72,180" fill="#ffffff" stroke-width="7"/>
      <!-- Cute smiling face -->
      <circle cx="88" cy="84" r="5.5" fill="#000000" stroke="none"/>
      <circle cx="112" cy="84" r="5.5" fill="#000000" stroke="none"/>
      <path d="M90 98 Q100 107 110 98" stroke-width="5"/>
      <!-- Little prickle dashes -->
      <path d="M68 72 L60 68 M132 70 L140 66 M44 64 L40 56 M156 54 L162 46" stroke-width="4.5"/>
    `),
  },
  {
    id: 'pizza',
    name: 'Happy Pizza',
    category: 'monsters',
    svg: wrapSvg(`
      <!-- Chunky pizza slice triangle -->
      <polygon points="36,54 164,54 100,180" fill="#ffffff" stroke-width="7.5"/>
      <!-- Puffy rounded crust at top -->
      <path d="M30 48 C30 30 64 24 100 24 C136 24 170 30 170 48 C170 60 158 64 146 60 C134 66 116 64 100 60 C84 64 66 66 54 60 C42 64 30 60 30 48 Z" fill="#ffffff" stroke-width="7"/>
      <!-- Round pepperonis -->
      <circle cx="70" cy="84" r="10" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="130" cy="84" r="10" fill="#ffffff" stroke-width="5.5"/>
      <circle cx="100" cy="144" r="9" fill="#ffffff" stroke-width="5.5"/>
      <!-- Kawaii eyes & big happy grin! -->
      <circle cx="84" cy="108" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="82" cy="106" r="2.2" fill="#ffffff" stroke="none"/>
      <circle cx="116" cy="108" r="6.5" fill="#000000" stroke="none"/>
      <circle cx="114" cy="106" r="2.2" fill="#ffffff" stroke="none"/>
      <path d="M88 122 Q100 132 112 122" stroke-width="5.5"/>
    `),
  },
  {
    id: 'cupcake',
    name: 'Frosted Cupcake',
    category: 'monsters',
    svg: wrapSvg(`
      <!-- Cherry stem & cherry on top -->
      <path d="M100 38 C102 24 114 20 120 26" stroke-width="5.5"/>
      <circle cx="100" cy="44" r="13" fill="#ffffff" stroke-width="6.5"/>
      <!-- Tall swirling frosting mound -->
      <path d="M44 108 C32 94 42 74 60 76 C62 56 84 48 100 54 C116 48 138 56 140 76 C158 74 168 94 156 108 Z" fill="#ffffff" stroke-width="7.5"/>
      <path d="M60 88 Q100 76 140 88" stroke-width="5"/>
      <!-- Cute sprinkles -->
      <path d="M72 68 L78 72 M124 68 L118 74 M96 66 L104 68" stroke-width="5"/>
      <!-- Ribbed baking cup wrapper -->
      <polygon points="48,108 152,108 136,178 64,178" fill="#ffffff" stroke-width="7.5"/>
      <path d="M72 108 L78 178 M128 108 L122 178" stroke-width="4.5"/>
      <!-- Cute smiling face on cup! -->
      <circle cx="88" cy="138" r="5.5" fill="#000000" stroke="none"/>
      <circle cx="112" cy="138" r="5.5" fill="#000000" stroke="none"/>
      <path d="M90 152 Q100 162 110 152" stroke-width="5"/>
    `),
  },

  // =========================================================================
  // 8. FUN (shapes)
  // =========================================================================
  {
    id: 'chunky-star',
    name: 'Chunky Star',
    category: 'shapes',
    svg: wrapSvg(`
      <!-- Bold plump 5-point star -->
      <polygon points="100,20 124,70 180,78 138,116 148,172 100,144 52,172 62,116 20,78 76,70" fill="#ffffff" stroke-width="7.5"/>
      <!-- Cute smiling star face -->
      <circle cx="82" cy="96" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="80" cy="93.5" r="2.5" fill="#ffffff" stroke="none"/>
      <circle cx="118" cy="96" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="116" cy="93.5" r="2.5" fill="#ffffff" stroke="none"/>
      <path d="M86 114 Q100 128 114 114" stroke-width="6"/>
      <!-- Rosy cheek marks -->
      <path d="M68 108 H74 M126 108 H132" stroke-width="4.5"/>
    `),
  },
  {
    id: 'big-heart',
    name: 'Big Heart',
    category: 'shapes',
    svg: wrapSvg(`
      <!-- Plump classic heart -->
      <path d="M100 174 C100 174 26 128 26 76 C26 46 48 28 72 28 C88 28 96 38 100 48 C104 38 112 28 128 28 C152 28 174 46 174 76 C174 128 100 174 100 174 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Stitched inner heart line for coloring fun -->
      <path d="M100 154 C100 154 44 116 44 76 C44 56 58 44 74 44 C88 44 96 54 100 62 C104 54 112 44 126 44 C142 44 156 56 156 76 C156 116 100 154 100 154 Z" stroke-dasharray="10 10" stroke-width="4.5"/>
      <!-- Glossy shine -->
      <path d="M56 64 C56 56 64 52 72 52" stroke-width="5.5"/>
    `),
  },
  {
    id: 'lightning',
    name: 'Lightning Bolt',
    category: 'shapes',
    svg: wrapSvg(`
      <!-- Comic zappy sparks -->
      <path d="M40 58 L54 66 M156 130 L170 138 M152 46 L162 34 M38 148 L50 140" stroke-width="5.5"/>
      <!-- Bold superhero lightning bolt -->
      <polygon points="116,20 52,108 98,108 78,180 152,88 106,88" fill="#ffffff" stroke-width="7.5"/>
      <!-- Inner highlight stripe -->
      <path d="M104 48 L74 96" stroke-width="4.5"/>
    `),
  },
  {
    id: 'happy-sun',
    name: 'Happy Sun',
    category: 'shapes',
    svg: wrapSvg(`
      <!-- 12 Chunky radiating sunbeams -->
      <polygon points="100,16 90,42 110,42" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="100,184 90,158 110,158" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="16,100 42,90 42,110" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="184,100 158,90 158,110" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="40,40 52,64 64,52" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="160,40 136,52 148,64" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="40,160 64,148 52,136" fill="#ffffff" stroke-width="5.5"/>
      <polygon points="160,160 148,136 136,148" fill="#ffffff" stroke-width="5.5"/>
      <!-- Big sunny center circle -->
      <circle cx="100" cy="100" r="48" fill="#ffffff" stroke-width="7.5"/>
      <!-- Joyful sun face -->
      <circle cx="82" cy="92" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="80" cy="89.5" r="2.5" fill="#ffffff" stroke="none"/>
      <circle cx="118" cy="92" r="7.5" fill="#000000" stroke="none"/>
      <circle cx="116" cy="89.5" r="2.5" fill="#ffffff" stroke="none"/>
      <path d="M80 110 Q100 130 120 110" stroke-width="6"/>
      <circle cx="68" cy="106" r="4" fill="#ffffff" stroke-width="4"/>
      <circle cx="132" cy="106" r="4" fill="#ffffff" stroke-width="4"/>
    `),
  },
  {
    id: 'speech-bubble',
    name: 'Speech Bubble',
    category: 'shapes',
    svg: wrapSvg(`
      <!-- Bold bouncy comic speech bubble with lots of room inside! -->
      <path d="M44 36 H156 C172 36 182 48 182 64 V116 C182 132 172 144 156 144 H90 L52 176 L62 144 H44 C28 144 18 132 18 116 V64 C18 48 28 36 44 36 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Subtle comic shine accent -->
      <path d="M36 62 C36 54 42 50 52 50" stroke-width="5"/>
    `),
  },
  {
    id: 'trophy',
    name: 'Winner Trophy',
    category: 'shapes',
    svg: wrapSvg(`
      <!-- Shine sparkles -->
      <path d="M100 18 V30 M62 24 L68 34 M138 24 L132 34" stroke-width="5"/>
      <!-- Big curved loop handles -->
      <path d="M58 58 C24 58 24 104 62 104" stroke-width="7.5"/>
      <path d="M142 58 C176 58 176 104 138 104" stroke-width="7.5"/>
      <!-- Pedestal stem & stepped base -->
      <rect x="88" y="124" width="24" height="28" fill="#ffffff" stroke-width="7"/>
      <rect x="54" y="150" width="92" height="28" rx="6" fill="#ffffff" stroke-width="7"/>
      <rect x="70" y="158" width="60" height="12" rx="3" fill="#ffffff" stroke-width="4.5"/>
      <!-- Main championship cup -->
      <path d="M54 44 H146 V84 C146 114 126 130 100 130 C74 130 54 114 54 84 Z" fill="#ffffff" stroke-width="7.5"/>
      <!-- Bold star emblem on front -->
      <polygon points="100,60 106,76 122,78 110,88 114,104 100,96 86,104 90,88 78,78 94,76" fill="#ffffff" stroke-width="5"/>
    `),
  },
];

/**
 * Return all stickers in a given category (or all stickers if categoryId is falsy or 'all').
 * @param {string} categoryId
 * @returns {Array<{id: string, name: string, category: string, svg: string}>}
 */
export function getStickersByCategory(categoryId) {
  if (!categoryId || categoryId === 'all') {
    return STICKERS.slice();
  }
  return STICKERS.filter((sticker) => sticker.category === categoryId);
}

/**
 * Look up a single sticker by its unique ID.
 * @param {string} id
 * @returns {{id: string, name: string, category: string, svg: string} | null}
 */
export function getStickerById(id) {
  return STICKERS.find((sticker) => sticker.id === id) || null;
}

const imageCache = new Map();

/**
 * Convert an inline SVG string into a cached HTMLImageElement safe for drawing
 * onto a 2D canvas without tainting it.
 * @param {string} svgString
 * @returns {Promise<HTMLImageElement>}
 */
export function svgToImage(svgString) {
  if (typeof svgString !== 'string' || !svgString.trim()) {
    return Promise.reject(new Error('svgToImage requires a non-empty SVG string'));
  }

  let normalized = svgString.trim();
  if (!normalized.includes('xmlns=')) {
    normalized = normalized.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  const cached = imageCache.get(normalized);
  if (cached) {
    return cached;
  }

  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => {
      imageCache.delete(normalized);
      reject(err instanceof Error ? err : new Error('Failed to load SVG image'));
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(normalized)}`;
  });

  imageCache.set(normalized, promise);
  return promise;
}
