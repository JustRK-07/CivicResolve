# Nanded map sources and limits

The desktop and mobile clients bundle the same photograph, outlines and town points. No map service, map token, GPS permission or tile download is needed to render either layer. The regional news service still needs a connection for fresh reports, verification and votes. The map shows a synthetic service area for demonstration. Consult the relevant authorities for official boundaries or navigation.

## What the pins mean

A point marks a public town centre. Select the pin or its area to open the taluka, or choose its name from the list. Zoom centres on the selected town. Reset restores all 16 towns. Numbers inside markers are counts of active **public advisories**. They are independent of citizen reports. Desktop green dots indicate verified advisories. The active problems panel excludes sensitive, hidden and restricted cases. It suppresses each group below three reports.

No complaint, house, evidence, or user coordinates are encoded in the map files. The coordinates printed below the map refer to a town, even when a resident starts a report from that location.

## Satellite layer

Imagery courtesy of NASA EOSDIS Global Imagery Browse Services (GIBS), Terra MODIS corrected reflectance in true colour, 20 January 2025. This is a static, regional image. Zoom enlarges the existing pixels. It cannot show current incidents or street-level detail.

- [NASA GIBS interface documentation](https://nasa-gibs.github.io/gibs-api-docs/access-basics/)
- [Original WMS request](https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor&STYLES=&SRS=EPSG:4326&BBOX=76.8,18.25,78.65,19.99&WIDTH=900&HEIGHT=900&FORMAT=image/jpeg&TIME=2025-01-20)
- The bundled [JPEG](../packages/design/nanded.jpg) measures 900 × 900 pixels. Its SHA-256 is `d236b8d59319943561697bab7476ae0ffa836bba7fa2c4a827a63a3b54f92b26`.

## Outlines and town centres

The [outline data](../packages/design/outlines.ts) is an adapted extract of [geoBoundaries gbOpen IND ADM3](https://www.geoboundaries.org/api/current/gbOpen/IND/ADM3/), ID `IND-ADM3-7132399`, representing 2018. Source credits go to Pathways Data Pvt. Ltd. and LG Directory. The adapted outline database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The [simplified GeoJSON snapshot](https://www.geoboundaries.org/data/snapshots/1c423398df24ddf6e730b116567d2181c9782778d0459c3f3b76ca2f9f12b6bc/gbOpen/IND/ADM3/geoBoundaries-IND-ADM3_simplified.geojson) was subset to exterior rings and rounded to SVG coordinates.

[Town coordinates](../packages/design/nandedMap.ts) are a selection from the [GeoNames India gazetteer](https://www.geonames.org/export/), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Source IDs accompany each point. The app uses the project's spellings, localized labels and manually positioned label anchors. GeoNames lists variants such as Mukher, Kandahar and Deglur.

The bounds in EPSG:4326 are 76.80–78.65° E and 18.25–19.99° N. Both layers use a square 1,000-unit viewport with north at the top. The unzoomed projection is

```text
x = (longitude − 76.80) × 1000 / 1.85
y = (19.99 − latitude) × 1000 / 1.74
```

The 16 points each fell inside a distinct polygon. The source feature labelled Biloli contained the Dharmabad town point, and the one labelled Dharmabad contained the Biloli point. The demo associates those two shapes by point containment. This is a display decision pending local administrative verification. Check containment again before updating either data source.
