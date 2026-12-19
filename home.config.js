export default {
  name: 'PeakHacks',
  // 64×64 PNG, 4px arms, ≤ 18000 bytes. docs/avatar.md
  skin: 'assets/me.png',
  languages: ['en'],
  start: { weather: 'haze' },
  weather: {
    city: 'Hamirpur',
    cityEn: 'Hamirpur',
    latitude: 31.7084,
    longitude: 76.5274,
    timezone: 'Asia/Kolkata',
  },
  // The top bar links every station; the Dock keeps five so it fits beside the radar on phones.
  dock: ['welcome', 'tracks', 'schedule', 'prizes', 'register'],
  mailbox: { endpoint: '', email: 'contact@peakhacks.dev', turnstileSitekey: '' },
  // PeakHacks, the chat widget/pet, served by /api/chat. Leave endpoint empty to hide it.
  // `icon` is the button/sprite image; swap in your own file and point this at it.
  agent: { endpoint: 'https://labyrinth-gdg.vercel.app/api/chat', icon: 'assets/labyrinth-icon.svg' },
  badge: false,
};
