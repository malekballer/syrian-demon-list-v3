export type ListId = 'syrian' | 'arab-aredl' | 'arab-platformer' | 'levantine';

export interface Demon {
  id: number;
  gd_level_id: number | null;
  name: string;
  creator: string | null;
  creators: string[];
  verifier: string | null;
  publisher: string | null;
  video_url: string | null;
  percent_to_qualify: number;
  tags: string[];
  thumbnail_url: string | null;
  is_platformer: boolean;
  password: string | null;
  created_at: string;
}

export interface RankedDemon extends Demon {
  rank: number;
  aredl_rank: number | null;
  points_100: number;
}

export interface Player {
  id: string;
  discord_id: string | null;
  username: string;
  country_code: string | null;
  governorate: string | null;
  bio: string | null;
  avatar_url: string | null;
  theme_color: string;
  name_color: string | null;
  socials: Record<string, string | null>;
  is_editor: boolean;
  is_plat_editor: boolean;
  is_admin: boolean;
  disable_bg_pattern: boolean;
  legacy_user_id: number | null;
  profile_show_top_n: number | null;
}

export interface GdRecord {
  id: string;
  list_id: ListId;
  player_id: string;
  demon_id: number;
  progress: number;
  video_url: string;
  raw_footage: string | null;
  mod_category: string | null;
  platform: string | null;
  notes: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  reviewed_at: string | null;
  sort_date?: string | null;
  video_uploaded_at?: string | null;
  is_private: boolean;
}

export interface GdPack {
  id: string;
  list_id: string | null;
  name: string;
  color: string | null;
  points: number | null;
  level_names: string[];
}