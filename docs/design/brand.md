# Sargow brand kit (v2, November 2026)

Replaces the navy/marigold/teal tokens in `docs/design/project/Main.dc.html`. Layouts in the `.dc.html` screens still apply; colours and type come from here.

**Name and tagline:** SARGOW · "Where Minds Grow Bright" (ml: "മനസ്സുകൾ തെളിയുന്നിടം"). Replaced "Learn Today · Lead Tomorrow" on 2026-11-21.

## Logo

Two learners rising from an open book under a star. The left figure is purple, the right is blue-to-cyan, and the book is navy (white on dark backgrounds).

- Admin: `apps/admin/src/components/BrandMark.tsx` (SVG, `onDark` for navy backgrounds) and `apps/admin/public/favicon.svg`.
- Mobile: `apps/mobile/lib/core/ui/brand_mark.dart` (painted, same shapes).

The vector is a simplified redraw of the brand sheet. Replace it with the designer's master SVG when you have one, and keep the same file names.

## Colour

| Token | Hex | Use |
|---|---|---|
| Deep navy | `#071B35` | Text, sidebar, dark surfaces |
| Royal blue | `#1255A5` | Primary buttons (white text), links, active nav, charts |
| Sky cyan | `#16BDE0` | Highlights and stars; text on it is navy, never white |
| Royal purple | `#6A2FB3` | Secondary accent, premium, charts, gradients |
| Light gray | `#F5F7FA` | App and page background |

- Brand gradient: royal blue → purple (135°). Active nav: royal blue → `#2A6FD6`.
- Status colours are written as words too: success `#127A4F`, danger `#B42318`.
- Orange `#F59E0B` is only for the fourth chart or stat colour.

## Type

Montserrat (400, 500, 600, 700, 800) for everything, with Noto Sans Malayalam as the fallback for Malayalam. Use 800 for page titles and big numbers, 700 for section titles, and 500–600 for body text.

## Shape

Cards are 16px, inputs and buttons 12px, chips 999px. Cards get a 1px border plus a soft shadow. Touch targets are at least 44px on web and 48px on mobile.

## Where the tokens live

- Admin: CSS variables at the top of `apps/admin/src/index.css`.
- Mobile: `VmColors` in `apps/mobile/lib/core/theme/app_theme.dart`. Old token names are kept on purpose: `marigold` is now cyan and `teal` is now royal blue, so existing screens follow the new brand.
