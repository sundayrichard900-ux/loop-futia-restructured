alter table public.user_appearance_preferences
  add column if not exists accent_theme text not null default 'blue';

alter table public.user_appearance_preferences
  drop constraint if exists user_appearance_preferences_accent_theme_check;

alter table public.user_appearance_preferences
  add constraint user_appearance_preferences_accent_theme_check
  check (accent_theme in (
    'blue', 'red', 'green', 'purple', 'orange',
    'teal', 'pink', 'indigo', 'amber', 'cyan'
  ));
