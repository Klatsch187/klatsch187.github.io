# Credits

What this site is made of, apart from its own code.

## Terrain

- **Lake Thun** (`public/relief/thun.bin`): © swisstopo, Federal Office of
  Topography, from the public height service. Summit heights as on the national map.
- **Countries** (the other files in `public/relief`):
  [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen, which combine
  - global ETOPO1 terrain data, U.S. National Oceanic and Atmospheric Administration,
  - United States 3DEP and global GMTED2010 and SRTM terrain data, courtesy of the
    U.S. Geological Survey,
  - Europe terrain data produced using Copernicus data and information funded by the
    European Union, EU-DEM layers,
  - Austria terrain data © offene Daten Österreichs, Digitales Geländemodell (DGM)
    Österreich,
  - United Kingdom terrain data © Environment Agency copyright and/or database right
    2015, all rights reserved,
  - Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017.
- **Lakes**: [Natural Earth](https://www.naturalearthdata.com/), public domain.

The grids are reduced to a few kilometres per point and drawn taller than life. They
are pictures, not maps to walk by.

## Maps and facts

- Country shapes: [world-atlas](https://github.com/topojson/world-atlas) (ISC), made from
  Natural Earth.
- Areas, capitals and languages:
  [mledoze/countries](https://github.com/mledoze/countries), made available under the
  [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).

## The character sheet

- IRONMAN results: [A dataset of 3.6 million IRONMAN triathlon records with transition
  times (2002-2026)](https://doi.org/10.5281/zenodo.23421027), version 4.0.0,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Described in Seffrin et al.,
  [Sci 2026, 8(9), 265](https://doi.org/10.3390/sci8090265). Only the finishers aged 18 to
  24 in Thun are used, reduced to 101 times per leg.
- Gym numbers: [Powered by FitnessVolt](https://fitnessvolt.com/strength-standards/),
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), from the gym dataset of
  Symmetric Strength. Men and women are put together, and of the pull-ups only the
  extra weight is used.
- The athlete's body is mixed from the shapes of
  [MakeHuman](https://github.com/makehumancommunity/mpfb2) (CC0).

## Libraries and fonts

- [three.js](https://threejs.org) (MIT) draws everything in 3D, [D3](https://d3js.org) (ISC)
  the maps, [Astro](https://astro.build) (MIT) builds the pages.
- [Hind](https://github.com/itfoundry/hind), SIL Open Font License. The signpost with six
  languages also uses IBM Plex Sans, Cairo and Noto Sans CJK, all SIL Open Font License.

## beUI

`src/scripts/split-flap.js`, `src/scripts/rolling-number.js` and
`src/scripts/confetti.js` are adapted from components of
[beUI](https://beui.dev) ([source](https://github.com/starc007/ui-components)).

    MIT License

    Copyright (c) 2026 Saurabh Chauhan

    Permission is hereby granted, free of charge, to any person obtaining a copy
    of this software and associated documentation files (the "Software"), to deal
    in the Software without restriction, including without limitation the rights
    to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
    copies of the Software, and to permit persons to whom the Software is
    furnished to do so, subject to the following conditions:

    The above copyright notice and this permission notice shall be included in all
    copies or substantial portions of the Software.

    THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
    IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
    FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
    AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
    LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
    OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
    SOFTWARE.
