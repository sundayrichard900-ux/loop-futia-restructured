-- Keep appearance preferences in sync with the real bundled Google Fonts.
alter table public.user_appearance_preferences
  drop constraint if exists user_appearance_preferences_font_theme_check;

alter table public.user_appearance_preferences
  add constraint user_appearance_preferences_font_theme_check
  check (font_theme in (
    'system',
    'inter',
    'interLight',
    'interSemiBold',
    'interBlack',
    'poppins',
    'montserrat',
    'raleway',
    'oswald',
    'oswaldBold',
    'playfair',
    'playfairBold',
    'lora',
    'merriweather',
    'dancingScript',
    'pacifico',
    'spaceMono',
    -- Retain previously saved values during upgrade.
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
