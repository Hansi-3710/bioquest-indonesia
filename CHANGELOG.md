# Changelog

## Unreleased — Species Heat Map

### Approved behavior and privacy

- Rename the heat-map mode to **Species Heat Map**. Keep **Observations** as the default mode.
- Observations shows every eligible, located sighting belonging to the signed-in user; it is not capped at 300 pins.
- Species Heat Map aggregates eligible, located sightings from all explorers who separately opt in to community map sharing. This consent is independent from research/model-training consent, defaults to off, covers existing and future eligible sightings, and can be withdrawn at any time.
- Community map output contains approximate cell totals and species summaries only. It never returns user IDs, observation IDs, names, photos, or exact GPS. It uses stored location cells so sensitive species retain their coarser granularity, including manually identified sightings.
- Provide species, species-category, and temporal filters; apply changes immediately. The All / Animals toggle is removed because species and category selection already cover that filtering need. Custom calendar dates remain disabled until **Custom range** is selected, and the two-handle timeline adjusts the same range.
- Keep the timeline available across a fixed 400-day window ending today, with calendar selections constrained to that window and never beyond the current local date.
- Show the number of sightings included in the current map and a scrollable species breakdown with each species' sighting count and most recent observation.
- Use an accessible, high-contrast heat ramp with a **Fewer per area → More per area** legend. Explain that locations are approximate and dates use local time.
- Accept valid GPS coordinates worldwide. Outside the legacy Indonesia grid, adjust longitude cell spacing by latitude to keep approximate cells coarse; automatically frame the map around available sightings. Existing observations with no stored location remain unmappable until a location-editing flow is added.
