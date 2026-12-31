# Open archive APIs and Library of Congress without bot blocks

Many public archives offer official open datasets and JSON APIs that work cleanly without hitting Cloudflare challenges or bot blocks. Use these first, pace every host, and never try to get around a CAPTCHA, login, or 403 challenge.

## Library of Congress without Cloudflare

Cold automated requests to `www.loc.gov/?fo=json` (including *Chronicling America*) hit a Cloudflare HTTP 403 challenge. Use these sanctioned zero-Cloudflare channels first:

| Channel | Address | What it holds |
|---|---|---|
| **Sanborn Fire Insurance Maps (AWS Open Data)** | https://loc-sanborn-maps.s3.us-west-2.amazonaws.com/ | 50,600 maps and 440,048 JPEGs, organised under `maps-by-state/<State>/data/<sanborn_id>_<sheet>.jpg` with an open metadata table (`metadata.csv` at the bucket root). Sheet 1 is usually the key/index map. |
| **LC Labs Open Data Packages** | https://data.labs.loc.gov/packages/ | Direct CSV/JSON metadata for 90,000+ digitized books (`digitized-books`), 3,511 telephone directory reels 1891–1988 (`telephone`), city directory holdings (`directories`), 39,526 stereographs 1850s–1924 (`stereographs`), and free-to-use sets (`free-to-use`). |
| **LoC IIIF Image API** | https://tile.loc.gov/image-services/iiif/ | High-resolution JPEGs of pages, maps and photos (open even when `tile.loc.gov/storage-services/` PDFs are challenged). |
| **LoC Linked Data Service** | https://id.loc.gov/authorities/ | Fast JSON `suggest2` endpoint for canonical name, subject and geographic headings. |
| **LoC MARC21 SRU Catalog** | https://lx2.loc.gov/sru/lcdb | Standard SRU 1.1 XML bibliographic search (`dc.title`, `dc.creator`, `dc.subject`, `dc.anywhere`). |
| **Internet Archive LoC Mirror** | https://archive.org/details/library_of_congress | 166,000+ digitized LoC books and documents with full-text inside-book search. |
| **Harvard AmericanStories** | https://huggingface.co/datasets/dell-research-harvard/AmericanStories | ~20 million *Chronicling America* newspaper pages (1770–1964, CC-BY-4.0) parsed into per-year tarballs. |
| **DPLA API v2** | https://api.dp.la/v2/items | Aggregates Library of Congress and US state libraries. Free instant key: `curl -X POST https://api.dp.la/v2/api_key/you@example.com`. |

### Official `www.loc.gov` allowlist

If you need live `www.loc.gov` JSON or *Chronicling America* search, ask the Library of Congress Computational Data Services team for an official per-user `User-Agent` allowlist value:

- Email **`compdataservices@ask.loc.gov`** or use https://ask.loc.gov/dataservices (choose `loc.gov JSON/YAML API`).
- Say it is for private, non-commercial historical/genealogical research, with at most 1 request every 5 seconds and an automatic 1-hour stop on any 403 or 429.
- Treat the issued `User-Agent` string like a secret key (save it in local git-ignored `.env` as `LOC_USER_AGENT`, never commit or log it).

## Free official archive APIs

| Archive | Key / signup | What it covers and gotchas |
|---|---|---|
| **NARA 1950 US Census API** | None | `https://1950census.archives.gov/api/search?state=...&county=...&name=...` — Major cities index as `City, County` (e.g. `Chicago, Cook`). Space-separated names OR-match, so filter results. Always read the Sample Lines at the bottom of the sheet. |
| **NARA Catalog API v2** | Free `NARA_API_KEY`: email `Catalog_API@nara.gov` (10,000 req/mo; bulk copy on https://registry.opendata.aws/nara-national-archives-catalog/) | `https://catalog.archives.gov/api/v2/records/search` (note `catalog.archives.gov/robots.txt` disallows crawlers, so use an API client rather than `open_page`). Watch out for hidden refusals: a wrong or missing key can come back as the site's HTML page with HTTP 200 and `x-cache: Error from cloudfront`. |
| **GovInfo / api.data.gov** | Instant free `GOVINFO_API_KEY` at https://api.data.gov/signup/ | `https://api.govinfo.gov/` — Private Relief Laws (`PLAW`: 19th-century private pension, immigration and land relief bills) and the Congressional Serial Set (`SERIALSET`) back to 1817. |
| **NYPL Digital Collections** | Free `NYPL_API_TOKEN` at https://api.repo.nypl.org/sign_up | `https://api.repo.nypl.org/api/v2/items/search` — New York City and Brooklyn directories, maps, Yizkor books and historical photos (10,000 default request limit). |
| **Europeana Search & IIIF** | Free 2-step `EUROPEANA_API_KEY`: account at https://www.europeana.eu/ then key at https://www.europeana.eu/en/account/api-keys | `https://api.europeana.eu/record/v2/search.json` — European national libraries, newspapers, photos and IIIF manifests. |
| **OpenArchieven.nl** | None | `https://api.openarch.nl/1.1/records/search.json` — Dutch/Belgian civil and church registers, French INSEE deaths, and Reclaim The Records US datasets. Note `place=` filters event place, not birthplace. |
| **French INSEE MatchID** | None | `https://deces.matchid.io/deces/api/v1/search` — French civil deaths since 1970 with exact `birthCity`, `birthCountry`, birth/death dates and certificate numbers. |
| **KB Delpher SRU** | None | `https://jsru.kb.nl/` — Historic Dutch newspapers (1618–1995) and family notices (*familieberichten*). |
| **Census of Ireland APIs** | None | `https://api-census.nationalarchives.ie/census/query` (1901/1911) and `https://c26-api.nationalarchives.ie/api/census/query_c26a` (1926). Pull surname rows in a broad integer age window and filter compound given names locally. |
| **UK Official Gazettes** | None | https://www.thegazette.co.uk/ — Statutory estate, probate and military notices since 1665. Note UK Probate Search (`probatesearch.service.gov.uk`) OR-matches multi-word given names. |

## Field-tested traps that cause false negatives

- **Internet Archive borrow-only (CDL) books:** Controlled Digital Lending volumes return 403 or empty search-inside errors that look like zero hits. Never log a search-inside miss on a borrow-only volume as `"none"` — read the printed index or log `"not searchable"`.
- **1880 US Census Soundex (`T746`):** Only households with a child aged 10 or younger got a Soundex card. Within each code, cards sort by given name and then by birthplace of the head.
- **1910 US Census (`T624`) on Internet Archive:** Pull high-resolution page JPEGs (`/download/<item>/page/n<leaf>_w5300.jpg`) rather than PDFs, which often drop faint ink in immigration columns. Check `scandata.xml` because leaf numbers differ from printed pages.
- **Iowa 1925 State Census:** Uniquely names both parents (including mother's maiden surname) and marriage place across a 3-frame booklet spread — always inspect the parents' page.
- **Illinois Statewide Marriage Index (`apps.ilsos.gov`):** Human-only, and silently truncates results at 150 rows without warning. Narrow by county whenever results approach 150.
- **Pennsylvania State Archives Death Indices (1906–1970s):** Open, no-login typed alphabetical PDFs by year and letter on `pa.gov`.
- **Find a Grave & US vital cutoffs:** Plain `location=` text is often ignored; filter by `locationId=` or cemetery. Always check "Other" photos for attached certificates or obituaries. Public SSA NUMIDENT ends at 2007 deaths; VA Nationwide Gravesite Locator covers private-cemetery markers mainly from 1997 onward.
- **Dutch pre-1811 & civil death acts:** Before 1811, search by patronymic stem and village rather than a fixed surname. On 1812–1830 civil death acts of children who stayed behind, check the scan for *wijlen de echtelieden* ("the late spouses"), which bounds when emigrant parents died overseas and is often left out of indexes.
