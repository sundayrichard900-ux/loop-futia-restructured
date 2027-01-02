-- Keep server-side appearance validation in sync with the font choices shipped by LOOP.
alter table public.user_appearance_preferences
  drop constraint if exists user_appearance_preferences_font_theme_check;

alter table public.user_appearance_preferences
  add constraint user_appearance_preferences_font_theme_check
  check (font_theme in (
    'system',
    'thin',
    'light',
    'regular',
    'medium',
    'bold',
    'black',
    'condensed',
    'serif',
    'display',
    'casual',
    'script',
    'mono'
  ));
