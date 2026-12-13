// Sample data used until the database is connected. Shapes match the Supabase tables,
// so swapping these for real queries later is straightforward.

export interface Creator {
  id: string;
  username: string;
  displayName: string;
  verified?: boolean;
  bio: string;
  followers: number;
  following: number;
  likes: number;
  hue: number; // avatar gradient hue
  avatarUrl?: string | null;
}

export interface Clip {
  id: string;
  creatorId: string;
  videoUrl: string;
  caption: string;
  sound: string;
  durationSeconds: number;
  likes: number;
  comments: number;
  saves: number;
  shares: number;
  views: number;
  location?: string;
  effect?: string;
  createdAt: string;
  hue: number; // poster gradient while the video loads
  creator?: Creator;        // set on clips loaded from Supabase
  allowComments?: boolean;
  posterUrl?: string | null;
}

export interface Comment {
  id: string;
  clipId: string;
  userId: string;
  user?: Creator;           // set on comments loaded from Supabase
  body: string;
  likes: number;
  ago: string;
  replies?: number;
}

export interface Notification {
  id: string;
  type: "like" | "comment" | "follow" | "mention" | "clip_removed" | "appeal_decided";
  actorId: string;
  body?: string;
  clipId?: string;
  ago: string;
  unread?: boolean;
}

// Short portrait sample videos (10 seconds each) bundled in public/samples.

export const creators: Creator[] = [
  { id: "u1", username: "clipstudio", displayName: "Clip Studio", verified: true, bio: "Create. Edit. Share. Go Live. ✨", followers: 1_200_000, following: 12, likes: 8_400_000, hue: 356 },
  { id: "u2", username: "kaye_plays", displayName: "Kaye", bio: "Gaming and good vibes 🎮", followers: 84_200, following: 310, likes: 1_020_000, hue: 280 },
  { id: "u3", username: "minji_00", displayName: "Minji", bio: "Dance covers every Friday", followers: 230_500, following: 188, likes: 3_400_000, hue: 200 },
  { id: "u4", username: "clea.mnl", displayName: "Clea", bio: "Manila food and city walks 🌆", followers: 51_900, following: 402, likes: 640_000, hue: 30 },
  { id: "u5", username: "launion.surf", displayName: "La Union Surf", verified: true, bio: "Waves of San Juan, La Union 🌊", followers: 19_300, following: 95, likes: 210_000, hue: 170 },
  { id: "u6", username: "chris.codes", displayName: "Christopher", bio: "Building Clip Studio 👨‍💻", followers: 1_204, following: 220, likes: 9_800, hue: 220 },
];

export const me = creators[5];

export const clips: Clip[] = [
  { id: "c1", creatorId: "u1", videoUrl: "/samples/clip1.mp4", caption: "Create. Edit. Share. ✨ #ClipStudio #GoodVibes #fyp", sound: "original sound - ClipStudio", durationSeconds: 10, likes: 248_700, comments: 4_321, saves: 67_200, shares: 12_900, views: 2_400_000, createdAt: "2026-11-28", hue: 340 },
  { id: "c2", creatorId: "u5", videoUrl: "/samples/clip2.mp4", caption: "Sunset session in San Juan 🌅 #LaUnion #surf #weekend", sound: "Golden Hour - Lofi Beats", durationSeconds: 10, likes: 18_400, comments: 312, saves: 2_100, shares: 880, views: 140_200, location: "San Juan, La Union", createdAt: "2026-11-27", hue: 20 },
  { id: "c3", creatorId: "u3", videoUrl: "/samples/clip3.mp4", caption: "New dance challenge, try it! 💃 #dance #challenge #fyp", sound: "Dance Floor - Minji Remix", durationSeconds: 10, likes: 96_300, comments: 2_840, saves: 11_400, shares: 6_200, views: 980_000, effect: "Sparkles", createdAt: "2026-11-27", hue: 270 },
  { id: "c4", creatorId: "u4", videoUrl: "/samples/clip4.mp4", caption: "Best street food in Binondo 🥟 #manila #foodtrip", sound: "original sound - clea.mnl", durationSeconds: 10, likes: 42_100, comments: 1_032, saves: 9_800, shares: 2_400, views: 410_000, location: "Binondo, Manila", createdAt: "2026-11-26", hue: 40 },
  { id: "c5", creatorId: "u2", videoUrl: "/samples/clip5.mp4", caption: "Clutch moment 🔥 #gaming #clutch #fyp", sound: "Epic Moments - Kaye", durationSeconds: 10, likes: 31_800, comments: 640, saves: 3_300, shares: 1_100, views: 300_400, effect: "Retro VHS", createdAt: "2026-11-25", hue: 300 },
  { id: "c6", creatorId: "u6", videoUrl: "/samples/clip6.mp4", caption: "Day 1 of building Clip Studio 👨‍💻 #coding #nextjs #buildinpublic", sound: "original sound - chris.codes", durationSeconds: 10, likes: 1_240, comments: 86, saves: 120, shares: 40, views: 12_800, createdAt: "2026-11-24", hue: 220 },
];

export const comments: Comment[] = [
  { id: "m1", clipId: "c1", userId: "u2", body: "This is so good! 🔥", likes: 1_204, ago: "2h", replies: 12 },
  { id: "m2", clipId: "c1", userId: "u3", body: "Love the vibes! 💕", likes: 842, ago: "3h", replies: 4 },
  { id: "m3", clipId: "c1", userId: "u4", body: "Can you do a tutorial? 🙏", likes: 530, ago: "5h" },
  { id: "m4", clipId: "c1", userId: "u5", body: "The editing on this is clean", likes: 211, ago: "6h" },
  { id: "m5", clipId: "c2", userId: "u4", body: "La Union sunsets never miss 🌅", likes: 98, ago: "1h" },
];

export const notifications: Notification[] = [
  { id: "n0", type: "clip_removed", actorId: "u1", body: "Flagged as spam: repeated links in the caption.", clipId: "c6", ago: "1m", unread: true },
  { id: "n1", type: "like", actorId: "u3", clipId: "c6", ago: "2m", unread: true },
  { id: "n2", type: "comment", actorId: "u2", body: "This is so cool, how did you make it?", clipId: "c6", ago: "15m", unread: true },
  { id: "n3", type: "follow", actorId: "u5", ago: "1h", unread: true },
  { id: "n4", type: "mention", actorId: "u4", body: "@chris.codes check this spot out!", clipId: "c4", ago: "3h" },
  { id: "n5", type: "like", actorId: "u1", clipId: "c6", ago: "5h" },
  { id: "n6", type: "follow", actorId: "u2", ago: "1d" },
  { id: "n7", type: "appeal_decided", actorId: "u1", body: "Your appeal was approved and your clip is back up.", clipId: "c6", ago: "2d" },
];

export const liveChat = [
  { userId: "u2", body: "This is so good!" },
  { userId: "u3", body: "Love the vibes! 💕" },
  { userId: "u4", body: "Can you do a tutorial? 🙏" },
  { userId: "u1", body: "Joined" },
  { userId: "u5", body: "Hello from La Union 🌊" },
  { userId: "u6", body: "Sending hearts ❤️" },
];

export const trendingTags = [
  { tag: "fyp", clips: 12_400 }, { tag: "ClipStudio", clips: 8_120 }, { tag: "GoodVibes", clips: 5_310 },
  { tag: "dance", clips: 4_870 }, { tag: "LaUnion", clips: 1_920 }, { tag: "foodtrip", clips: 1_640 },
  { tag: "coding", clips: 980 }, { tag: "gaming", clips: 3_220 },
];

export const sounds = [
  "Golden Hour - Lofi Beats", "Dance Floor - Minji Remix", "City Lights - Chill Mix",
  "Summer in Manila - Indie Pop", "Epic Moments - Kaye", "original sound",
];

export const creatorById = (id: string) => creators.find((c) => c.id === id) ?? creators[0];
export const clipById = (id: string) => clips.find((c) => c.id === id);
export const clipsByCreator = (id: string) => clips.filter((c) => c.creatorId === id);
