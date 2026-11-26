# crashoutent.com

Static one-page site for Crash Out Entertainment. No build step. Upload the folder (without `brand-src/` and `tools/`) to any static host.

## Files
- `index.html`: one-page scroll. Full-screen panels that snap: 3D icon, artists, releases, what we do, Crash Out Nights, contact plus giant wordmark. Kept to minimal text on purpose.
- `assets/js/hero3d.js`: first panel. The square CO icon read as what it draws: a rectangular prism seen slightly from above. The "C" is a round opening in its top face and the "O" a tilted elliptical opening through the front (cut with three-bvh-csg). Matte warm white with a fine plaster-like grain, lit by a soft studio setup (diffuse room environment, a softbox from above, one soft shadow-casting key) plus ambient occlusion; pure black background, no reflections or glare. Turns in, then sways slowly and follows the pointer. Proportions are constants at the top of the file.
- `assets/js/main.js`: active dot/nav link per panel, panel reveals, mascot mood switch (click the mascot in the Nights panel).
- `assets/css/style.css`: pure black background, paper `#dddddd` text. Outfit for text; Archivo Expanded is the font of "entertainment" in the logo.
- `assets/img/co-logo*.svg`, `co-icon.svg`: converted from `02_MARKA/Logo/CO_Logo_Vektor.pdf` and `Ikon-ve-Maskot/CO_Ikon_01.pdf` in the shared drive (`tools/pdf2svg.py`).
- `assets/img/maskot/`: the nine mascot types, resized to 900 px.
- `brand-src/`: original downloads from the shared drive, `02_MARKA`. Not for upload.

## To fill in before going live
- Artist links (Instagram, Spotify, YouTube), if wanted on the page.
- Social links in the footer (account handles were not confirmed).
- Contact address: `social@crashoutent.com` for now. Change it if a `contact@` / `booking@` address is opened.
- `og:image` (link preview image) and the Crash Out Nights #3 date and venue.

## Preview locally
```
python3 -m http.server 4173 --directory crashoutent-site
```
three.js loads from jsDelivr, so the 3D icon needs an internet connection. Without one the first panel shows the flat icon after 4 seconds.
