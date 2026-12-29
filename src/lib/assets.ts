
import type { AppCategory } from '../types';

import logoImage from '../assets/images/emmanuel_tech_logo_1797604400847.jpg';
import heroImage from '../assets/images/hero_store_banner_1797604402092.jpg';
import productivityImage from '../assets/images/banner_productivity_apps_1797604401640.jpg';
import gamesImage from '../assets/images/banner_games_showcase_1797604403572.jpg';
import creativeImage from '../assets/images/banner_creative_tools_1797604403411.jpg';
import studioImage from '../assets/images/banner_developer_studio_1797604403920.jpg';



export const BRAND_ASSETS = {
  logo: logoImage,
  heroBanner: heroImage,
  productivityBanner: productivityImage,
  gamesBanner: gamesImage,
  creativeBanner: creativeImage,
  developerStudio: studioImage,
} as const;


export const ICON_PRESETS = [
  { id: 'rocket', label: 'Launch' },
  { id: 'compass', label: 'Explore' },
  { id: 'wave', label: 'Audio' },
  { id: 'layers', label: 'Notes' },
  { id: 'gamepad', label: 'Play' },
  { id: 'shield', label: 'Utility' },
  { id: 'book', label: 'Learn' },
  { id: 'grid', label: 'Studio' },
] as const;

export const ICON_COLORS = [
  { id: 'cobalt', label: 'Cobalt', bg: 'bg-[#1D4ED8]', accent: '#93C5FD', fg: '#FFFFFF' },
  { id: 'emerald', label: 'Emerald', bg: 'bg-[#059669]', accent: '#A7F3D0', fg: '#FFFFFF' },
  { id: 'coral', label: 'Coral', bg: 'bg-[#EA580C]', accent: '#FED7AA', fg: '#FFFFFF' },
  { id: 'amber', label: 'Amber', bg: 'bg-[#D97706]', accent: '#FDE68A', fg: '#FFFFFF' },
  { id: 'teal', label: 'Teal', bg: 'bg-[#0D9488]', accent: '#99F6E4', fg: '#FFFFFF' },
  { id: 'indigo', label: 'Indigo', bg: 'bg-[#4338CA]', accent: '#C7D2FE', fg: '#FFFFFF' },
  { id: 'rose', label: 'Rose', bg: 'bg-[#E11D48]', accent: '#FECDD3', fg: '#FFFFFF' },
  { id: 'slate', label: 'Slate', bg: 'bg-[#1E293B]', accent: '#CBD5E1', fg: '#FFFFFF' },
] as const;

export const BANNER_PRESETS = [
  { id: 'none', label: 'No cover image', url: '' },
  { id: 'productivity', label: 'Productivity Geometry', url: BRAND_ASSETS.productivityBanner },
  { id: 'games', label: 'Coastal Island Diorama', url: BRAND_ASSETS.gamesBanner },
  { id: 'creative', label: 'Optical Glass & Dial', url: BRAND_ASSETS.creativeBanner },
  { id: 'studio', label: 'Developer Desk', url: BRAND_ASSETS.developerStudio },
] as const;

export interface CuratedCollection {
  id: string;
  title: string;
  subtitle: string;
  category: AppCategory;
  image: string;
  accentClass: string;
}

export const CURATED_COLLECTIONS: CuratedCollection[] = [
  {
    id: 'productivity',
    title: 'Focus & Productivity',
    subtitle: 'Notes, planners, and fast everyday organizers',
    category: 'Productivity',
    image: BRAND_ASSETS.productivityBanner,
    accentClass: 'text-[#1D4ED8]',
  },
  {
    id: 'games',
    title: 'Indie Games & Adventures',
    subtitle: 'Hand-picked worlds, puzzles, and arcade titles',
    category: 'Games',
    image: BRAND_ASSETS.gamesBanner,
    accentClass: 'text-[#059669]',
  },
  {
    id: 'creative',
    title: 'Creative & Audio Tools',
    subtitle: 'Sound recorders, editors, and studio utilities',
    category: 'Creative',
    image: BRAND_ASSETS.creativeBanner,
    accentClass: 'text-[#EA580C]',
  },
];

export interface SampleAppBlueprint {
  id: string;
  name: string;
  packageName: string;
  tagline: string;
  description: string;
  releaseNotes: string;
  category: AppCategory;
  version: string;
  minAndroid: string;
  sizeLabel: string;
  sizeBytes: number;
  apkUrl: string;
  apkFileName: string;
  iconPreset: string;
  iconColor: string;
  bannerUrl: string;
  featured: boolean;
}

export const SAMPLE_APPS: SampleAppBlueprint[] = [
  {
    id: 'sample-pulse-notes',
    name: 'Pulse Notes',
    packageName: 'com.emmanueltech.pulsenotes',
    tagline: 'Clean offline notebooks, checklists, and fast daily reminders.',
    description:
      'Pulse Notes keeps your meeting notes, study guides, and grocery lists organized without clutter or ads. Create color-coded folders, pin important checklists, search instantly across hundreds of pages, and export clean text summaries anytime. Note: This starter entry includes a lightweight sample demo APK that you can replace with your own signed Android build from Admin.',
    releaseNotes: 'Added pinned quick checklists, improved offline search speed, and refreshed typography.',
    category: 'Productivity',
    version: '2.1.0',
    minAndroid: 'Android 9.0+',
    sizeLabel: '1.0 KB',
    sizeBytes: 1024,
    apkUrl: '/api/sample-apk/pulse-notes',
    apkFileName: 'PulseNotes-2.1.0-demo.apk',
    iconPreset: 'layers',
    iconColor: 'cobalt',
    bannerUrl: BRAND_ASSETS.productivityBanner,
    featured: true,
  },
  {
    id: 'sample-harbor-quest',
    name: 'Harbor Quest',
    packageName: 'com.emmanueltech.harborquest',
    tagline: 'Relaxing island puzzle voyage with handcrafted coastal stages.',
    description:
      'Chart calm sunlit bays, rebuild the hilltop lighthouse, and unlock 40 bite-sized route puzzles designed for quick sessions on the go. Plays smoothly offline with touch-friendly controls and zero intrusive popups. Note: This starter entry includes a lightweight sample demo APK that you can replace with your own signed Android build.',
    releaseNotes: 'Introduced 8 new coastal harbor levels and smoother one-thumb camera controls.',
    category: 'Games',
    version: '1.4.2',
    minAndroid: 'Android 10.0+',
    sizeLabel: '1.0 KB',
    sizeBytes: 1024,
    apkUrl: '/api/sample-apk/harbor-quest',
    apkFileName: 'HarborQuest-1.4.2-demo.apk',
    iconPreset: 'gamepad',
    iconColor: 'emerald',
    bannerUrl: BRAND_ASSETS.gamesBanner,
    featured: true,
  },
  {
    id: 'sample-prism-audio',
    name: 'Prism Audio Studio',
    packageName: 'com.emmanueltech.prismaudio',
    tagline: 'Crisp voice memos, podcast trimming, and balanced EQ presets.',
    description:
      'Record lectures, song ideas, and crisp spoken interviews directly on your Android phone. Trim silences visually, apply warm voice clarity presets, and export standard audio tracks ready to share. Note: This starter entry includes a lightweight sample demo APK that you can replace with your own signed Android build.',
    releaseNotes: 'New rotary gain trim control, faster waveform preview, and reduced battery use.',
    category: 'Creative',
    version: '3.0.1',
    minAndroid: 'Android 9.0+',
    sizeLabel: '1.0 KB',
    sizeBytes: 1024,
    apkUrl: '/api/sample-apk/prism-audio',
    apkFileName: 'PrismAudio-3.0.1-demo.apk',
    iconPreset: 'wave',
    iconColor: 'coral',
    bannerUrl: BRAND_ASSETS.creativeBanner,
    featured: false,
  },
  {
    id: 'sample-quick-scan',
    name: 'QuickScan Tools',
    packageName: 'com.emmanueltech.quickscan',
    tagline: 'Instant document cropping, QR reader, and unit converter in one.',
    description:
      'Replace three single-purpose utilities with one compact toolkit. Capture crisp receipt scans with automatic edge framing, decode Wi-Fi and web QR codes safely before opening links, and convert currencies, lengths, and storage units offline. Note: This starter entry includes a lightweight sample demo APK that you can replace with your own signed Android build.',
    releaseNotes: 'Added safe QR link preview before opening and refined document contrast enhancement.',
    category: 'Tools',
    version: '1.8.0',
    minAndroid: 'Android 8.0+',
    sizeLabel: '1.0 KB',
    sizeBytes: 1024,
    apkUrl: '/api/sample-apk/quick-scan',
    apkFileName: 'QuickScan-1.8.0-demo.apk',
    iconPreset: 'shield',
    iconColor: 'teal',
    bannerUrl: '',
    featured: false,
  },
];
