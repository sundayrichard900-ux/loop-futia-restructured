alter table public.user_appearance_preferences
  add column font_theme text not null default 'system'
  check (font_theme in ('system', 'serif', 'rounded', 'mono'));
