# Press Start · The Geography of a Hit

An interactive D3 explorable about video game sales. The story follows release cohorts, sales concentration, and differences in genre preferences across markets. The market lab lets readers weight two markets and look up individual title-platform records.

## Run locally

From this folder, run `python3 -m http.server 8000` and open `http://localhost:8000/`. D3 and the dataset are bundled locally and the site has no build step.

## GitHub Pages

Keep these files at the root of the public repository. In **Settings → Pages**, choose **Deploy from a branch**, then select **main** and **/(root)**. See the [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Set `videoUrl` near the top of `charts.js` to the team’s YouTube demo URL to show the video link under Data Notes.

## Data and library

The supplied CSV matches the schema of [Video Game Sales](https://www.kaggle.com/datasets/gregorut/videogamesales), a historical VGChartz scrape. The site explains the coverage, release-year exclusions, and sales-share calculations under Data Notes. The bundled D3 license is included.
