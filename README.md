# taranaki-site

One-page site for Alpha Serenity by Taranaki Naturals. Plain HTML, CSS and JavaScript: no framework, no build step, no checkout. Every buy button opens the Amazon listing.

## Files

- `index.html`: the page
- `privacy.html`: privacy notice
- `404.html`: shown for any missing page, links back to the home page
- `pages/` and `products/`: redirects from the old store addresses to the home page
- `css/tokens.css`: brand colours and fonts, the only place they are defined
- `css/site.css`: layout and styles
- `js/site.js`: scroll effects and flip cards
- `js/bottle.js`: the 3D bottle, drawn with WebGL2 from `img/label-flat.webp`
- `fonts/`: Montserrat and Open Sans, self-hosted under the SIL Open Font License

## Preview locally

Serve the folder with any static server, for example:

    npx serve .

Opening `index.html` straight from disk will not load the scripts.

## Good to know

- The site sets no cookies and loads nothing from other hosts. A content security policy in each page enforces that.
- With reduced motion on, or without JavaScript or WebGL, the page falls back to a still layout with a photo of the bottle.
